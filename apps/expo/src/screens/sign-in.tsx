import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { SafeAreaView } from 'react-native-safe-area-context'

import { Button } from '@/components/button'
import { Field } from '@/components/form'
import { errorFeedback, successFeedback } from '@/components/haptics'
import { openLink } from '@/components/open-link'
import { T } from '@/components/text'
import { webUrl } from '@/data/config'
import { confirmCode, signIn } from '@/data/session'
import type { SignInResult } from '@/data/session'
import { colors, spacing } from '@/theme/tokens'

export function SignInScreen() {
  const [step, setStep] = useState<'password' | 'code'>('password')
  const [mail, setMail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(request: Promise<SignInResult>) {
    setBusy(true)
    setError('')
    const result = await request
    setBusy(false)
    if (result.step === 'error') {
      errorFeedback()
      setError(result.message)
    } else if (result.step === 'code') {
      setPassword('')
      setStep('code')
    } else successFeedback()
  }
  const submitPassword = () => { if (mail.trim() && password) void run(signIn(mail, password)) }
  const submitCode = () => { if (code.trim()) void run(confirmCode(code)) }
  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView behavior="padding" style={styles.page}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Image source={require('../../assets/icon.png')} style={styles.logo} />
          <T variant="title" role="heading">{step === 'password' ? 'Anmelden' : 'Zweiter Faktor'}</T>
          <T muted>{step === 'password' ? 'Melde dich an, um MITTE OS zu öffnen.' : 'Gib den Code aus deiner Authenticator-App ein.'}</T>
          {!!error && <T color={colors.badge} role="alert">{error}</T>}
          {step === 'password' ? (
            <>
              <Field label="E-Mail-Adresse" value={mail} onChangeText={setMail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" />
              <Field label="Passwort" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={submitPassword} returnKeyType="go" />
              <Button label="Anmelden" busy={busy} disabled={!mail.trim() || !password} onPress={submitPassword} />
              <View style={styles.links}>
                <Button variant="plain" label="Mitglied werden" onPress={() => { void openLink(webUrl('/registrieren')) }} />
              </View>
            </>
          ) : (
            <>
              <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus onSubmitEditing={submitCode} />
              <Button label="Bestätigen" busy={busy} disabled={!code.trim()} onPress={submitCode} />
              <Button variant="plain" label="Zurück" onPress={() => { setStep('password'); setCode(''); setError('') }} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.sidebar },
  content: { flexGrow: 1, justifyContent: 'center', gap: spacing.lg, padding: spacing.xl, width: '100%', maxWidth: 440, alignSelf: 'center' },
  logo: { width: 64, height: 64, borderRadius: 14 },
  links: { alignItems: 'center' }
})
