// Creates a fresh, testnet-only key in .env. Refuses to overwrite an existing one.
import { existsSync, writeFileSync } from 'node:fs'
import { generatePrivateKey, privateKeyToAddress } from 'viem/accounts'

if (existsSync('.env')) {
  console.error('.env already exists. Delete it yourself if you really want a new key.')
  process.exit(1)
}
const key = generatePrivateKey()
writeFileSync('.env', `# Testnet-only warmup key. Never fund it with real assets or commit this file.\nWARMUP_PRIVATE_KEY=${key}\n`, { mode: 0o600 })
console.log('Warmup address:', privateKeyToAddress(key))
console.log('Key saved to .env (git-ignored). Fund this address from the Pharos Atlantic faucet.')
