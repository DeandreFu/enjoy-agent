# auth-flow Specification

## Purpose

TBD - created by archiving change desktop-voice-ui. Update Purpose after archive.

## Requirements

### Requirement: Login page displayed when no session exists

The app SHALL display a Login page as the initial screen when no valid Supabase session is found in `electron-store`.

#### Scenario: Fresh app launch shows login

- **WHEN** the app launches and no `authToken` exists in `electron-store`
- **THEN** the `"login"` page is displayed; `"dashboard"`, `"voice"`, and `"incoming-call"` pages are not accessible

#### Scenario: Returning user bypasses login

- **WHEN** the app launches and a valid `authToken` exists in `electron-store`
- **THEN** the app navigates directly to `"dashboard"` without showing the login screen

### Requirement: Supabase email/password sign-in

The Login page SHALL call `supabase.auth.signInWithPassword({ email, password })` on form submit.

#### Scenario: Successful sign-in navigates to dashboard

- **WHEN** the user enters valid credentials and submits the form
- **THEN** `supabase.auth.signInWithPassword` returns a session, the access token is stored via `window.electronAPI.storeSet('authToken', token)`, and the app navigates to `"dashboard"`

#### Scenario: Invalid credentials shows error message

- **WHEN** the user enters incorrect credentials
- **THEN** the API returns an error and a shadcn `Badge` variant `"destructive"` displays the error message below the form; the app remains on the login page

#### Scenario: Submit button shows loading state

- **WHEN** the sign-in request is in flight
- **THEN** the submit `Button` is `disabled` and displays a loading spinner (Skeleton or spinner animation)

### Requirement: useAuth hook manages session lifecycle

`src/hooks/useAuth.ts` SHALL subscribe to `supabase.auth.onAuthStateChange` and expose `{ session, signIn, signOut, loading }`.

#### Scenario: Token refreshed automatically

- **WHEN** Supabase emits `TOKEN_REFRESHED`
- **THEN** `window.electronAPI.storeSet('authToken', newToken)` is called with the new token

#### Scenario: Session expired navigates to login

- **WHEN** Supabase emits `SIGNED_OUT`
- **THEN** `window.electronAPI.storeSet('authToken', '')` is called and the app navigates to `"login"`

### Requirement: IPC channels for electron-store persistence

`electron/preload.ts` SHALL expose `storeSet(key: string, value: string): Promise<void>` and `storeGet(key: string): Promise<string | null>` via `window.electronAPI`.

#### Scenario: Token persists across app restart

- **WHEN** `storeSet('authToken', token)` is called and the app is restarted
- **THEN** `storeGet('authToken')` returns the same token
