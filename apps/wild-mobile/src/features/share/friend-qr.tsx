import { Canvas, Path, Skia } from '@shopify/react-native-skia'
import { encodeQR } from 'qr'
import { useEffect, useMemo, useState } from 'react'
import { Text, View } from 'react-native'
import { api, ApiError, isOffline } from '@/features/game/api'
import { LoadingCreature } from '@/features/look/loading'
import { look } from '@/features/look/tokens'
import { Body, Card, TextButton } from '@/features/look/ui'

/**
 * "Show to a friend": a server-signed `spor-wild:` code for this species, drawn as a QR with Skia. It names the species
 * and an expiry (10 minutes), nothing about you. Your friend scans it with WILD's Scan and gets a normal encounter:
 * they still have to hold to catch, and nothing is added to anyone's album by the scan.
 */
export function FriendQr({ mint, name, onClose }: { mint: string; name: string; onClose: () => void }) {
  const [code, setCode] = useState<{ payload: string; expiresAt: string } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [round, setRound] = useState(0)

  useEffect(() => {
    let live = true
    api.shareCreature(mint).then((result) => { if (live) { setCode(result); setProblem(null) } }).catch((error) => {
      if (!live) return
      setProblem(isOffline(error) ? "You're offline. Reconnect to show it." : error instanceof ApiError ? error.message : 'Try again in a moment.')
    })
    return () => { live = false }
  }, [mint, round])
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const size = 248
  const path = useMemo(() => {
    if (!code) return null
    const grid = encodeQR(code.payload, 'raw', { ecc: 'medium', border: 2 })
    const cell = size / grid.length
    const builder = Skia.PathBuilder.Make()
    grid.forEach((row, y) => row.forEach((dark, x) => { if (dark) builder.addRect(Skia.XYWHRect(x * cell, y * cell, cell + 0.4, cell + 0.4)) }))
    return builder.build()
  }, [code])

  const left = code ? Math.max(0, Date.parse(code.expiresAt) - now) : 0
  const expired = Boolean(code) && left === 0
  const clock = `${Math.floor(left / 60_000)}:${String(Math.floor((left % 60_000) / 1000)).padStart(2, '0')}`

  return (
    <Card style={{ alignItems: 'center', gap: 10 }}>
      <Text style={{ fontFamily: look.display, fontSize: 22, color: look.ink, textAlign: 'center' }}>Show {name} to a friend</Text>
      <Body size={13} style={{ textAlign: 'center' }}>They scan it in WILD and get a chance to catch it. It holds the species only, nothing about you.</Body>
      <View style={{ width: size + 16, height: size + 16, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: look.outline, borderColor: look.ink,
        alignItems: 'center', justifyContent: 'center' }}>
        {path && !expired ? (
          <Canvas style={{ width: size, height: size }} accessibilityLabel={`Creature code for ${name}`}>
            <Path path={path} color={look.ink} />
          </Canvas>
        ) : problem ? <Body size={13} color={look.ink} style={{ textAlign: 'center', padding: 16 }}>{problem}</Body>
          : expired ? <Body size={14} color={look.ink} style={{ textAlign: 'center', padding: 16 }}>This code expired.</Body>
            : <LoadingCreature label="Drawing the code…" size={72} />}
      </View>
      {code && !expired ? <Body size={13}>Expires in {clock}</Body> : null}
      <View style={{ flexDirection: 'row', gap: 18 }}>
        {expired || problem ? <TextButton label="New code" onPress={() => { setCode(null); setProblem(null); setRound((r) => r + 1) }} /> : null}
        <TextButton label="Done" onPress={onClose} />
      </View>
    </Card>
  )
}
