# Fakes

Every stand-in, and what replaces it. Code marks each one with `STUB(Snn)`, and a check compares the two.

| Id  | Fake                                                                               | Where                                   | Replaced by                                                        | Status  |
| --- | ---------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------ | ------- |
| S01 | A retailer that runs on this machine, with a catalog and failures a test controls  | `packages/testing/src/fake-retailer.ts` | Stays for tests; a live source joins it only after approval        | active  |
| S02 | An email sender that records instead of sending                                    | P4-04                                   | Resend, in P8, for one approved address                            | planned |
| S03 | A sign-in issuer that signs test tokens                                            | `packages/testing/src/test-issuer.ts`   | Cognito, in P13. Stays for tests; the API refuses it in production | active  |
| S04 | An inbox with invented retailer emails, that can lose its history or refuse access | `packages/testing/src/fake-inbox.ts`    | Stays for tests; Gmail, read-only, in P4-06                        | active  |
