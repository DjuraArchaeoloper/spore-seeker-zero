import { getBase58Decoder, getBase64Decoder, getBase64Encoder, getTransactionDecoder, getTransactionEncoder, type Transaction } from '@solana/kit'
import type { useMobileWallet } from '@wallet-ui/react-native-kit'
import { api, type Seal } from '@/features/game/api'
import { authorizeInSession, withAuthorizedSession } from '@/features/save/sign'

type Wallet = Pick<ReturnType<typeof useMobileWallet>, 'connectAnd' | 'chain' | 'identity'>

export class SealWalletMismatch extends Error {
  constructor(readonly expected: string) {
    super('That wallet is not the one your collection is saved to.')
  }
}

type SealSession = {
  authorize: (params: { chain: string; identity: unknown }) => Promise<{ accounts: { address: string }[] }>
  signTransactions: (params: { transactions: Transaction[] }) => Promise<Transaction[]>
}

/**
 * Seals a world first on Solana devnet. The server builds a Memo transaction it pays for, with the player's saved
 * wallet as a required signer; the wallet only signs (MWA signTransactions, never signAndSend), and the server checks
 * the signature and the exact message before co-signing and submitting. The transaction is fetched before the wallet
 * opens, so nothing touches the network while the wallet is in front. One seal per world first: a repeat returns the
 * existing one.
 */
export async function sealWorldFirst(wallet: Wallet, mint: string): Promise<Seal> {
  const prepared = await api.sealPrepare(mint)
  if (prepared.seal) return prepared.seal
  if (!prepared.transaction || !prepared.wallet) throw new Error('The seal could not be prepared.')
  const unsigned = getTransactionDecoder().decode(getBase64Encoder().encode(prepared.transaction))
  let signed: Transaction | null = null
  await withAuthorizedSession(wallet, (useToken) => wallet.connectAnd(async (session) => {
    const mwa = session as unknown as SealSession
    const auth = await authorizeInSession(mwa, wallet, useToken)
    const addresses = auth.accounts.map((account) => getBase58Decoder().decode(getBase64Encoder().encode(account.address)))
    if (!addresses.includes(prepared.wallet!)) throw new SealWalletMismatch(prepared.wallet!)
    ;[signed] = await mwa.signTransactions({ transactions: [unsigned] })
  }))
  if (!signed) throw new Error('The wallet did not sign.')
  const wire = getBase64Decoder().decode(getTransactionEncoder().encode(signed) as Uint8Array)
  const result = await api.sealSubmit(mint, wire)
  if (!result.seal) throw new Error('The seal was not accepted.')
  return result.seal
}
