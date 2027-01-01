# What P2-03 taught

## 1. What did we implement?

The API can now tell who is calling. A request carries an access token, and `apps/api/src/tokens.ts` checks it: who signed
it, which sign-in system and app it came from, what kind of token it is, and whether it is still in date.
`requireRole()` in `apps/api/src/auth.ts` then lets the request through, or answers:

| Answer | Meaning                                                    |
| ------ | ---------------------------------------------------------- |
| 401    | We do not know who you are. Sign in                        |
| 403    | We know who you are, and you may not do this               |
| 503    | We cannot check right now. Signing in again would not help |

`GET /api/v1/me` proves the whole chain: token, role, `withActor()`, row security, answer.

There is no Cognito yet. `packages/testing/src/test-issuer.ts` makes a key pair and signs real tokens of the same shape, so the
tests check real signatures.

## 2. Why this way?

- **A library checks the signature.** `aws-jwt-verify` is made by AWS for Cognito. Home-made token checks are a classic way
  to get hacked.
- **We check the client and the kind ourselves.** Cognito's access tokens have no audience. Without these checks, a token
  made for another app, or an ID token, would work here.
- **Public keys are fetched once and kept.** Otherwise every request would wait for Cognito.
- **The refusal does not say why.** "Unauthenticated" helps an honest caller enough. "Wrong issuer" helps an attacker.
- **Three locks on the test issuer.** It needs a setting to be trusted at all. Even then the API must listen only to this
  machine, and production refuses it.
- **The issuer's name is checked before the library sees the token.** The library keeps a note of every issuer name it meets,
  even in a forged token, and never clears it. An independent review sent 20,000 forged tokens and memory grew by 200 MB.
- **A route that forgets the check breaks.** `callerOf()` throws if nobody verified the caller, so the mistake is an error
  page and not an open door.

## 3. What alternatives exist?

- Sessions in the API: a random id, looked up on each request. Easy to cancel, but every request needs the lookup. The web
  app will use one in P7, and keep the tokens on its server.
- An API Gateway authorizer, which checks tokens before our code runs. Less code, tied to AWS, and harder to test locally.
- `jose` for checking as well as for signing. Fine too, but Cognito's rules would then be ours to get right.
- Cognito in a local emulator. Heavier, and not the real one either.

## 4. What are the trade-offs?

- A token is good until it expires, even if the person was removed a minute ago. Short lifetimes keep that small.
- Roles are read from the token, so a new role takes effect at the next token.
- `OPERATOR` does not include `USER`. Each route names everyone it allows, which is longer and has no surprises.
- The test issuer shows that our checks work. It does not show that Cognito's tokens look as we expect. P13 does that.

## 5. How would I troubleshoot it?

For a 401, look inside the token before looking at the code. The middle part is only encoded, not secret:

```bash
node -e "console.log(Buffer.from(process.argv[1].split('.')[1], 'base64url').toString())" "<token>"
```

Compare `iss`, `client_id`, `token_use` and `exp` with `AUTH_ISSUER`, `AUTH_CLIENT_IDS` and the time now. Never paste a real
token into a website or a chat: until it expires, whoever has it is you.

A stranger can cause a 503 too: a token with an unknown key id makes the library wait 10 seconds before it asks for keys
again. People whose key is already known notice nothing. Nothing logs the reason yet; that comes with the API's logs in P5.

For a 403, look at `cognito:groups`. For a 503, the API cannot reach the issuer, or its keys make no sense.

**Cause a failure on purpose.** In `apps/api/src/tokens.ts`, change `token_use: z.literal('access')` to
`token_use: z.string()`. Guess which tests fail and why, then run `pnpm exec vitest run --project node apps/api`. Undo it with
`git restore apps/api/src/tokens.ts`.

## 6. What should I understand independently of this project?

- The three parts of a JWT, and that signing is not encrypting.
- Public and private keys: anyone can check a signature, only the issuer can make one.
- The difference between an ID token and an access token.
- 401 against 403.
- Why `alg: none`, and signing with the public key as a password, are famous attacks.

## 7. What interview questions could come from it?

- How does an API check a token without calling the sign-in system each time?
- What happens when the issuer changes its keys?
- How would you cancel a token before it expires?
- Why should an API refuse an ID token?
- How do you test sign-in without the real sign-in system, and what does such a test not prove?

## In my own words

<!-- Joshua writes this. An agent leaves it empty and does not suggest text. -->
