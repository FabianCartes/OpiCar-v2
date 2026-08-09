# OTP 6-Digit Email Verification Design Spec

## Overview
Implement an in-app 6-digit One-Time Password (OTP) verification flow when users sign up, eliminating external link redirects and enabling seamless immediate login upon code entry.

## User Flow
1. User enters Name, Email, Password, Confirm Password -> Taps **CREAR MI CUENTA**.
2. `signUp` registers user in Supabase. Supabase sends a 6-digit OTP code to user's email via custom SMTP (`opicarcontact@gmail.com`).
3. App transitions to **VERIFICAR CÓDIGO** UI state.
4. User enters 6-digit code -> Taps **VERIFICAR Y ENTRAR**.
5. `verifyOtp` validates token with Supabase (`type: 'signup'`).
6. Session is activated and user is logged into the app.

## Affected Files
- `apps/mobile/src/contexts/AuthContext.tsx`: Add `verifyOtp` function.
- `apps/mobile/src/screens/AuthScreen.tsx`: Add OTP verification step state, 6-digit input UI, verification error handling, and resend option.
