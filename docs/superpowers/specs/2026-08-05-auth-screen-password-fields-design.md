# AuthScreen Password Visibility & Confirmation Design Spec

## Overview
Enhance the mobile authentication screen (`AuthScreen.tsx`) by adding a password confirmation field during registration and password visibility toggles (eye icons) for all password inputs.

## Requirements

1. **Password Visibility Toggle**:
   - Add eye icon (`eye-outline` / `eye-off-outline` from `@expo/vector-icons/Ionicons`) inside password input containers.
   - Toggling the icon switches `secureTextEntry` state between `true` and `false`.
   - Separate visibility state for primary password and confirm password fields.

2. **Confirm Password Field**:
   - Display a "Repetir Contraseña" field in the registration form (`!isLogin`).
   - Validate that `password === confirmPassword` before submitting registration.
   - Display error message `"Las contraseñas no coinciden."` if they do not match.

3. **UI Consistency**:
   - Match existing dark/orange theme (`bg-[#000000]`, `text-[#F9F9F9]`, `border-[#333333]`, accent `#E85002`).

## Affected Files
- `apps/mobile/src/screens/AuthScreen.tsx`: Add states (`confirmPassword`, `showPassword`, `showConfirmPassword`), update UI inputs and validation logic.
