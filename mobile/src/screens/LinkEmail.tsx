import { useState } from 'react'
import { View } from 'react-native'
import { T, Card, Field, Button, ErrorText } from '@/components/ui'
import { api } from '@/lib/api'

// Apple Hide My Email: type the real email, get a code, and this login is matched to that email's records.
export function LinkEmail({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function run(fn: () => Promise<any>) { setBusy(true); setErr(null); try { await fn() } catch (x: any) { setErr(x.message) } setBusy(false) }
  return (
    <Card style={{ backgroundColor: '#FFF6E0', marginBottom: 14 }}>
      <T style={{ fontSize: 13, lineHeight: 19 }}>Apple is hiding your email address, so we cannot find your bookings, tenancy or properties. Enter the email address you gave us and we will send a code to confirm it.</T>
      <View style={{ marginTop: 10, gap: 8 }}>
        <Field value={email} onChangeText={setEmail} placeholder="your real email" autoCapitalize="none" keyboardType="email-address" autoCorrect={false} editable={!sent} />
        {sent ? <Field value={code} onChangeText={setCode} placeholder="6-digit code" keyboardType="number-pad" maxLength={6} /> : null}
        {sent
          ? <Button title="Confirm code" loading={busy} onPress={() => run(async () => { await api.post({ action: 'link-verify', email, code }); onDone() })} />
          : <Button title="Send code" loading={busy} onPress={() => run(async () => { await api.post({ action: 'link-send', email }); setSent(true) })} />}
        <ErrorText>{err}</ErrorText>
      </View>
    </Card>
  )
}
