# Authentication Token Flow

## Overview

This project uses a **two-phase token mechanism** for authenticating API calls in Cypress E2E tests:

1. **Token Capture** – Intercept the authentication response during login and extract the JWT token from the response headers.
2. **Token Persistence** – Write the captured token to a fixture JSON file.
3. **Token Injection** – Read the token from the fixture file and pass it as an `Authorization` header to subsequent API calls.

The system supports two separate user contexts:
- **Office side** (GPA) – token stored in `fixtures/authOffice.json`
- **Supplier side** (PRO) – token stored in `fixtures/authSupplier.json`

---

## Phase 1: Token Capture (Intercept)

Located in: `support/loginCommands.js`

### Office Token

```
interceptGpaAuthToken_virt()
```

- Sets up a `cy.intercept` on the GPA authentication endpoint:  
  `{baseUrlOffice}/api/Permissions/gpa/Authentication/Authenticate?issupplier=false`
- Injects the `IDNUM` header into the outgoing request.
- On response, reads the `tokenjwt` header and stores it in a module-level variable (`capturedGpaToken`) prefixed with `"Bearer "`.

### Supplier Token

```
interceptProAuthToken_virt()
```

- Sets up a `cy.intercept` on the PRO authentication endpoint:  
  `{baseUrlSupplier}/api/Permissions/pro/Authentication/Authenticate`
- Same pattern: injects `IDNUM`, captures `tokenjwt` from the response headers.

---

## Phase 2: Token Persistence (Write to File)

### Office

```
writeGpaTokenToFile()
```

Writes the captured token to:
```
cypress/fixtures/authOffice.json → { "token": "Bearer eyJ..." }
```

### Supplier

```
writeProTokenToFile()
```

Writes the captured token to:
```
cypress/fixtures/authSupplier.json → { "token": "Bearer eyJ..." }
```

---

## Phase 3: Token Retrieval (Read from File)

Located in: `support/loginCommands.js`

```javascript
Cypress.Commands.add("getAuthToken", (auth) => {
  return cy.fixture(auth).then((data) => {
    return data.token;
  });
});
```

Usage in test files:
```javascript
cy.getAuthToken("authOffice.json").then((_authoffice) => {
  cy.getAuthToken("authSupplier.json").then((_authsupplier) => {
    // _authoffice and _authsupplier now hold the Bearer token strings
  });
});
```

---

## Phase 4: Token Injection into API Calls

The retrieved token is passed as a parameter to action methods and API utility classes, which inject it into the `Authorization` header of every `cy.request` / `cy.api` call.

### Example – Custom Command

```javascript
cy.request({
  method: "GET",
  url: Cypress.env('baseUrlOffice') + "/api/Auctions/AuctionGpa/GetFullAuction/" + auctionNum,
  headers: {
    Authorization: auth_office,   // ← token injected here
    IdNum: Cypress.env('officeUserNum')
  }
});
```

### Example – Utility Class Method

```javascript
// e2e/utils/apiMethodsForTenders.js
apiChangeTenderStatus(tenderId, authoffice) {
  return cy.request({
    method: 'GET',
    url: Cypress.env('baseUrlOffice') + '/api/TendersOffice/DigitalBox/updateStatusAndDates?digitalBoxId=' + tenderId,
    headers: {
      'Authorization': authoffice,   // ← token injected here
      '50k': '4c12c3f6',
      IdNum: "999801202"
    }
  });
}
```

---

## Full Flow Diagram (per test)

```
beforeEach:
  ┌─────────────────────────────────────────────────────┐
  │ 1. cy.interceptGpaAuthToken_virt()                  │  ← Register intercept
  │ 2. cy.visit(baseUrlOffice)                          │  ← Triggers login
  │ 3. cy.wait("@authenticategpa")                      │  ← Wait for auth response
  │ 4. cy.writeGpaTokenToFile()                         │  ← Save token to fixture
  └─────────────────────────────────────────────────────┘

it (test body):
  ┌─────────────────────────────────────────────────────┐
  │ 5. cy.visit(baseUrlSupplier)                        │  ← (if needed)
  │ 6. cy.wait("@authenticatepro")                      │
  │ 7. cy.writeProTokenToFile()                         │
  │                                                     │
  │ 8. cy.getAuthToken("authOffice.json")               │  ← Read token
  │      .then((_authoffice) => {                       │
  │         cy.getAuthToken("authSupplier.json")        │
  │           .then((_authsupplier) => {                │
  │              actions.doSomething(                    │
  │                _authoffice, _authsupplier           │  ← Pass to methods
  │              );                                     │
  │           });                                       │
  │      });                                            │
  └─────────────────────────────────────────────────────┘
```

---

## Additional: Request Header Injection (IDNUM)

The command `add50kHeaderIntercepts()` registers intercepts on all HTTP methods for both Office and Supplier base URLs, injecting the `IDNUM` header (current user ID) into every outgoing request automatically. This runs in `beforeEach` alongside the token capture.

---

## Key Files

| File | Role |
|------|------|
| `support/loginCommands.js` | Token intercept, capture, write, and read commands |
| `fixtures/authOffice.json` | Persisted office token |
| `fixtures/authSupplier.json` | Persisted supplier token |
| `e2e/utils/apiMethodsForTenders.js` | Example of token usage in API utility class |
| `support/officeAuctionCommands.js` | Example of token usage in custom commands |
