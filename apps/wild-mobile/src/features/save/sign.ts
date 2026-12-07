import { getBase58Decoder, getBase64Decoder, getBase64Encoder } from '@solana/kit'
import { createSignInMessageText } from '@solana/wallet-standard-util'
import type { useMobileWallet } from '@wallet-ui/react-native-kit'
import { api, type Challenge, type SignatureBody } from '@/features/game/api'

type Wallet = Pick<ReturnType<typeof useMobileWallet>, 'signIn' | 'connectAnd' | 'chain' | 'identity'>
type AuthorizeSession = { authorize: (params: { chain: string; identity: unknown; auth_token?: string }) => Promise<{ accounts: { address: string }[] }> }

/**
 * Authorizes inside an open wallet session, reusing the cached authorization when there is one. A fresh authorize can
 * hand back a different account (the MWA Fake Wallet mints one per authorization), so the account that just signed in
 * must be reauthorized, not replaced. Falls back to a fresh authorize only if the wallet rejects the old token.
 */
export async function authorizeInSession(session: AuthorizeSession, wallet: Pick<Wallet, 'chain' | 'identity'>) {
  const token = (wallet as { store?: { $authToken?: { get(): string | undefined } } }).store?.$authToken?.get()
  if (token) {
    try {
      return await session.authorize({ chain: wallet.chain, identity: wallet.identity, auth_token: token })
    } catch (error) {
      // Same rule as wallet-ui's own authorizeMobileWalletSession: only a refused token earns a fresh authorize.
      if (field(error, 'code') !== 'ERROR_AUTHORIZATION_FAILED') throw error
    }
  }
  return session.authorize({ chain: wallet.chain, identity: wallet.identity })
}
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
 * back to authorize + signMessages over the server's exact SIWS text, in one session, when a wallet can't do sign-in. A user rejection is never
 * retried. Never signs or sends a transaction.
 */
export async function signChallenge(wallet: Wallet, purpose: 'link' | 'unlink'): Promise<SignatureBody> {
  const challenge: Challenge = await api.challenge(purpose)
  try {
    const result = await wallet.signIn(challenge.payload)
    // Wallets without native SIWS go through the MWA protocol's own fallback, which can hand back the signed text in
    // an encoding wallet-ui decodes wrongly. Use the result only if it really is our message; else sign it explicitly.
    const text = new TextDecoder().decode(result.signedMessage)
    if (text.includes(`Nonce: ${challenge.payload.nonce}`) && text.startsWith(`${challenge.payload.domain} wants you to sign in`)) {
      return {
        nonce: challenge.payload.nonce, method: 'signIn', address: result.account.address,
        signedMessage: base64(result.signedMessage), signature: base64(result.signature),
      }
    }
    console.warn('[wild-wallet] sign-in result is not the issued message; signing it explicitly')
  } catch (error) {
    console.warn('[wild-wallet] sign-in did not complete', field(error, 'code'), error instanceof Error ? error.message : String(error))
    if (walletProblem(error) !== 'failed') throw error
  }
  // One wallet session for the fallback: authorize, then sign the exact SIWS text for that account. Two sessions could
  // hand back different accounts (a fresh authorization), and the signer must be the address we send. The text is
  // built here with the same createSignInMessageText the server uses to rebuild it from its stored payload, so no
  // network call happens while the wallet is in front (backgrounded apps can lose DNS mid-session).
  let body: SignatureBody | null = null
  await wallet.connectAnd(async (session) => {
    const mwa = session as unknown as FallbackSession
    const auth = await authorizeInSession(mwa, wallet)
    const account = auth.accounts[0]
    const address = getBase58Decoder().decode(getBase64Encoder().encode(account.address))
    const message = new TextEncoder().encode(createSignInMessageText({ ...challenge.payload, address }))
    const [signed] = await mwa.signMessages({ addresses: [account.address], payloads: [message] })
    body = {
      nonce: challenge.payload.nonce, method: 'signMessage', address,
      signedMessage: base64(message), signature: base64(splitSigned(message, signed)),
    }
  })
  if (!body) throw new Error('The wallet did not sign.')
  return body
}

type FallbackSession = {
  authorize: (params: { chain: string; identity: unknown }) => Promise<{ accounts: { address: string }[] }>
  signMessages: (params: { addresses: string[]; payloads: Uint8Array[] }) => Promise<Uint8Array[]>
}
