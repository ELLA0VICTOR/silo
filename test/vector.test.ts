// Checks the 0x53 encoder against the official test vector in PharosNetwork/pharos-proposal sponsored_transaction.md.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { keccak256, parseSignature, recoverAddress, type Address, type Hex } from 'viem'
import { decode, payerDigest, senderDigest, serialize } from '../core/sponsored.ts'

const VECTOR = {
  signed: '0x53f8aa82053980010a82c3508080826000c0941563915e194d8cfba1943570603f7606a3115508b8418db884349cab407ff72e20e2210dce9c197fb20972669e5229c63b6797a9786813be0756a50d40116344bea784813e3edc06c12297b69c28bb517609c3da324f0001a095792930f25103b264d0214d94b1474761e60ac682fcf4fb872025f7fc0464d0a04ada0eb20f64b5be56c19f9c34fcf026079129a9393da5d5171ab398a1d441eb' as Hex,
  hash: '0xc66e09ea428485b2dbf61a7c74b39acaf302aa8670b3dd7d4f212c06709607fe',
  senderDigest: '0xbcdd6a47eb61aebd0bf0c10495715e0b79117e7574f9c29232a13c1dd469e761' as Hex,
  payerDigest: '0xa869aff4d1e5e7842591555af8f4d4ae957f4f16ce67846dae43ce4917401143' as Hex,
  sender: '0x19e7e376e7c213b7e7e7e46cc70a5dd086daff2a' as Address,
  payer: '0x1563915e194d8cfba1943570603f7606a3115508',
}

test('decodes the vector fields', () => {
  const tx = decode(VECTOR.signed)
  assert.equal(tx.chainId, 1337n)
  assert.equal(tx.nonce, 0n)
  assert.equal(tx.maxPriorityFeePerGas, 1n)
  assert.equal(tx.maxFeePerGas, 10n)
  assert.equal(tx.gasLimit, 50000n)
  assert.equal(tx.to, null)
  assert.equal(tx.data, '0x6000')
  assert.equal(tx.payer.toLowerCase(), VECTOR.payer)
})

test('sender digest, payer digest, re-encoding and hash match the vector', () => {
  const tx = decode(VECTOR.signed)
  assert.equal(senderDigest(tx), VECTOR.senderDigest)
  assert.equal(payerDigest(tx, VECTOR.sender), VECTOR.payerDigest)
  assert.equal(serialize(tx, tx.signature), VECTOR.signed)
  assert.equal(keccak256(VECTOR.signed), VECTOR.hash)
})

test('signatures recover the vector sender and payer', async () => {
  const tx = decode(VECTOR.signed)
  const sender = await recoverAddress({ hash: VECTOR.senderDigest, signature: tx.signature })
  assert.equal(sender.toLowerCase(), VECTOR.sender)
  // payer_data is r || s || y_parity (65 bytes) for an EOA payer.
  const payer = await recoverAddress({ hash: VECTOR.payerDigest, signature: parseSignature(tx.payerData) })
  assert.equal(payer.toLowerCase(), VECTOR.payer)
})
