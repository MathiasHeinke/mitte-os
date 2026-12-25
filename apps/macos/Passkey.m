#import <AppKit/AppKit.h>
#import <AuthenticationServices/AuthenticationServices.h>
#include <node_api.h>

// Electron 45.8.2 übergibt die verlangte Benutzerprüfung nicht an macOS.
// Diese Übergangslösung entfällt mit electron/electron#56117.
static NSArray *Anfragen(NSData *aufgabe) {
    NSString *domain = @"mitte.de";
    ASAuthorizationPlatformPublicKeyCredentialProvider *system =
        [[ASAuthorizationPlatformPublicKeyCredentialProvider alloc] initWithRelyingPartyIdentifier:domain];
    ASAuthorizationSecurityKeyPublicKeyCredentialProvider *usb =
        [[ASAuthorizationSecurityKeyPublicKeyCredentialProvider alloc] initWithRelyingPartyIdentifier:domain];
    NSArray *anfragen = @[[system createCredentialAssertionRequestWithChallenge:aufgabe],
                          [usb createCredentialAssertionRequestWithChallenge:aufgabe]];
    for (id<ASAuthorizationPublicKeyCredentialAssertionRequest> anfrage in anfragen) {
        anfrage.userVerificationPreference = ASAuthorizationPublicKeyCredentialUserVerificationPreferenceRequired;
    }
    return anfragen;
}

@interface MittePasskey : NSObject <ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding>
@property(nonatomic, strong) ASAuthorizationController *dialog;
@property(nonatomic, strong) NSWindow *fenster;
@property(nonatomic) napi_threadsafe_function antwort;
@end

static MittePasskey *aktiv;

@implementation MittePasskey
- (ASPresentationAnchor)presentationAnchorForAuthorizationController:(ASAuthorizationController *)controller {
    return self.fenster;
}

- (void)abschliessen:(NSDictionary *)daten {
    if (aktiv != self) return;
    napi_threadsafe_function antwort = self.antwort;
    aktiv = nil;
    void *wert = (__bridge_retained void *)daten;
    if (napi_call_threadsafe_function(antwort, wert, napi_tsfn_nonblocking) != napi_ok) {
        CFBridgingRelease(wert);
    }
    napi_release_threadsafe_function(antwort, napi_tsfn_release);
}

- (void)authorizationController:(ASAuthorizationController *)controller
   didCompleteWithAuthorization:(ASAuthorization *)ergebnis {
    id<ASAuthorizationPublicKeyCredentialAssertion> nachweis = (id)ergebnis.credential;
    if (![nachweis conformsToProtocol:@protocol(ASAuthorizationPublicKeyCredentialAssertion)] ||
        !nachweis.userID.length || !nachweis.credentialID.length || !nachweis.rawAuthenticatorData.length ||
        !nachweis.rawClientDataJSON.length || !nachweis.signature.length) {
        [self abschliessen:@{}];
        return;
    }
    [self abschliessen:@{@"id": nachweis.credentialID, @"userHandle": nachweis.userID,
                        @"clientDataJSON": nachweis.rawClientDataJSON,
                        @"authenticatorData": nachweis.rawAuthenticatorData, @"signature": nachweis.signature}];
}

- (void)authorizationController:(ASAuthorizationController *)controller didCompleteWithError:(NSError *)fehler {
    BOOL abgebrochen = [fehler.domain isEqualToString:ASAuthorizationErrorDomain] &&
                       fehler.code == ASAuthorizationErrorCanceled;
    [self abschliessen:abgebrochen ? nil : @{}];
}
@end

// Erst auf der Ereignisschleife von Node die Antwort an das aufrufende Fenster geben.
static void Zurueck(napi_env env, napi_value callback, void *kontext, void *wert) {
    NSDictionary *daten = CFBridgingRelease(wert);
    if (!env || !callback) return;
    napi_value ergebnis, empfaenger;
    napi_get_undefined(env, &empfaenger);
    napi_get_null(env, &ergebnis);
    if (daten) {
        napi_create_object(env, &ergebnis);
        for (NSString *name in daten) {
            NSData *inhalt = daten[name];
            napi_value feld;
            napi_create_buffer_copy(env, inhalt.length, inhalt.bytes, NULL, &feld);
            napi_set_named_property(env, ergebnis, name.UTF8String, feld);
        }
    }
    napi_call_function(env, empfaenger, callback, 1, &ergebnis, NULL);
}

static napi_value Start(napi_env env, napi_callback_info info) {
    napi_value argumente[2], name;
    size_t anzahl = 2, laenge;
    void *bytes;
    napi_get_cb_info(env, info, &anzahl, argumente, NULL, NULL);
    NSWindow *fenster = NSApp.keyWindow;
    if (![NSThread isMainThread] || aktiv || !fenster || anzahl != 2 ||
        napi_get_buffer_info(env, argumente[0], &bytes, &laenge) != napi_ok || laenge != 32) {
        napi_throw_error(env, NULL, "Passkey-Auswahl nicht verfügbar");
        return NULL;
    }
    napi_create_string_utf8(env, "Mitte-Passkey", NAPI_AUTO_LENGTH, &name);
    napi_threadsafe_function antwort;
    if (napi_create_threadsafe_function(env, argumente[1], NULL, name, 1, 1, NULL, NULL, NULL,
                                        Zurueck, &antwort) != napi_ok) {
        napi_throw_error(env, NULL, "Passkey-Auswahl konnte nicht gestartet werden");
        return NULL;
    }
    aktiv = [MittePasskey new];
    aktiv.antwort = antwort;
    aktiv.fenster = fenster;
    aktiv.dialog = [[ASAuthorizationController alloc] initWithAuthorizationRequests:
        Anfragen([NSData dataWithBytes:bytes length:laenge])];
    aktiv.dialog.delegate = aktiv;
    aktiv.dialog.presentationContextProvider = aktiv;
    [aktiv.dialog performRequests];
    return NULL;
}

static napi_value Abbrechen(napi_env env, napi_callback_info info) {
    MittePasskey *vorgang = aktiv;
    [vorgang.dialog cancel];
    [vorgang abschliessen:nil];
    return NULL;
}

NAPI_MODULE_INIT() {
    napi_property_descriptor methoden[] = {
        { "start", NULL, Start, NULL, NULL, NULL, napi_default, NULL },
        { "abbrechen", NULL, Abbrechen, NULL, NULL, NULL, napi_default, NULL }
    };
    napi_define_properties(env, exports, 2, methoden);
    return exports;
}
