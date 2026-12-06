import { getBase64Decoder } from '@solana/kit'
import type { useMobileWallet } from '@wallet-ui/react-native-kit'
import { api, type Challenge, type SignatureBody } from '@/features/game/api'

type Wallet = Pick<ReturnType<typeof useMobileWallet>, 'signIn' | 'connect' | 'signMessages'>
export type WalletProblem = 'rejected' | 'no_wallet' | 'failed'

const base64 = (bytes: Uint8Array) => getBase64Decoder().decode(bytes)

function field(error: unknown, key: 'code' | 'message') {
  return error !== null && typeof error === 'object' && key in error ? String((error as Record<string, unknown>)[key]) : ''
}

/** Plain classification of Mobile Wallet Adapter failures, so the UI never shows a raw protocol error. */
export function walletProblem(error: unknown): WalletProblem {
  const code = field(error, 'code')
  const message = `${field(error, 'message')} ${error instanceof Error ? error.message : ''}`.toLowerCase()
  if (code === 'ERROR_WALLET_NOT_FOUND' || message.includes('no installed wallet')) return 'no_wallet'
  if (['-1', '-3', 'ERROR_AUTHORIZATION_FAILED', 'ERROR_NOT_SIGNED', 'ERROR_SESSION_CLOSED', 'ERROR_ASSOCIATION_CANCELLED'].includes(code)
    || /cancel|declin|reject|denied|not signed|authorization request failed|closed/.test(message)) return 'rejected'
  return 'failed'
}

/** MWA signMessages returns the message with the 64-byte ed25519 signature appended. */
function splitSigned(message: Uint8Array, signed: Uint8Array) {
  if (signed.length === 64) return signed
  if (signed.length === message.length + 64) return signed.slice(message.length)
  throw new Error('The wallet returned an unexpected signature.')
}

/**
 * Asks the wallet to sign the server-issued Sign In With Solana payload. Uses MWA sign-in (one wallet sheet) and falls
 * back to connect + signMessages over the exact SIWS text when a wallet can't do sign-in. A user rejection is never
 * retried. Never signs or sends a transaction.
 */
export async function signChallenge(wallet: Wallet, purpose: 'link' | 'unlink'): Promise<SignatureBody> {
  const challenge: Challenge = await api.challenge(purpose)
  try {
    const result = await wallet.signIn(challenge.payload)
    return {
      nonce: challenge.payload.nonce, method: 'signIn', address: result.account.address,
      signedMessage: base64(result.signedMessage), signature: base64(result.signature),
    }
  } catch (error) {
    if (walletProblem(error) !== 'failed') throw error
  }
  const account = await wallet.connect()
  const fallback = await api.challenge(purpose, account.address)
  if (!fallback.message) throw new Error('No sign-in message to sign.')
  const message = new TextEncoder().encode(fallback.message)
  const signed = await wallet.signMessages(message)
  return {
    nonce: fallback.payload.nonce, method: 'signMessage', address: account.address,
    signedMessage: base64(message), signature: base64(splitSigned(message, signed)),
  }
}
