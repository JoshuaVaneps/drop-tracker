# Evidence for P2-03

| Criterion                                                                        | Test or command                                                                                            | Commit  | CI run                                                                            |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------- |
| No token, or an expired, altered, wrong-issuer or wrong-client one, gives 401    | `apps/api/src/auth.test.ts`, "BE-01 a token that is not good enough gives 401", one test for each and more | 0c4624c | [PR 5 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101242220) |
| An ID token is refused as an access token                                        | The same group, "an ID token" and "an ID token that also names the client"                                 | 0c4624c | [PR 5 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101242220) |
| A valid token without the group gives 403                                        | `auth.test.ts`, "without a role gives 403"                                                                 | 0c4624c | [PR 5 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101242220) |
| The actor in the database is the token's subject, never a value from the request | `apps/api/src/me.int.test.ts`                                                                              | 0c4624c | [PR 5 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101242220) |
| The app will not start in production mode with the test issuer configured        | `packages/config/src/index.test.ts`, "S03 the test issuer"                                                 | 0c4624c | [PR 5 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101242220) |

These were also broken on purpose, one at a time, and the tests noticed each: the client check, the token kind, an empty
subject, a missing expiry, 503 for missing keys, the role check, `no-store`, the production refusal, and Cognito lookalikes.

Two independent reviews then found that forged tokens could fill the API's memory, that a good token could be called bad
just after a key change, and that the test issuer's refusal relied on one exact word. Each got a test that failed before its
fix.

## What this does not show

- That real Cognito tokens look as we expect, or that its keys can be reached from our network. P13.
- That a removed person loses access at once. They keep it until their token expires.
