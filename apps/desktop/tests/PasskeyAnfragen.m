// Die echten macOS-Anfragen vor dem Öffnen des Systemdialogs prüfen.
#import "../../macos/Passkey.m"
int main(void) {
    @autoreleasepool {
        NSData *aufgabe = [NSMutableData dataWithLength:32];
        NSArray *anfragen = Anfragen(aufgabe);
        if (anfragen.count != 2) return 1;
        for (id<ASAuthorizationPublicKeyCredentialAssertionRequest> anfrage in anfragen) {
            if (![anfrage.userVerificationPreference isEqualToString:ASAuthorizationPublicKeyCredentialUserVerificationPreferenceRequired] ||
                ![anfrage.challenge isEqualToData:aufgabe]) return 2;
        }
    }
    return 0;
}
