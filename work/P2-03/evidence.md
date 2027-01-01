# Evidence for P2-03

Commits and CI runs are added when the pull request has run.

| Criterion                                                                        | Test or command                                                                                            | Commit | CI run |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------ | ------ |
| No token, or an expired, altered, wrong-issuer or wrong-client one, gives 401    | `apps/api/src/auth.test.ts`, "BE-01 a token that is not good enough gives 401", one test for each and more |        |        |
| An ID token is refused as an access token                                        | The same group, "an ID token" and "an ID token that also names the client"                                 |        |        |
| A valid token without the group gives 403                                        | `auth.test.ts`, "without a role gives 403"                                                                 |        |        |
| The actor in the database is the token's subject, never a value from the request | `apps/api/src/me.int.test.ts`                                                                              |        |        |
| The app will not start in production mode with the test issuer configured        | `packages/config/src/index.test.ts`, "S03 the test issuer"                                                 |        |        |

Nine protections were also broken on purpose, one at a time. The tests noticed every one.

## What this does not show

- That real Cognito tokens look as we expect, or that its keys can be reached from our network. P13.
- That a removed person loses access at once. They keep it until their token expires.
