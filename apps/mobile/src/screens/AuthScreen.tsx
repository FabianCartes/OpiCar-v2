import React, { useState } from 'react';
import {
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../contexts/AuthContext';

export const AuthScreen: React.FC = () => {
  const [isLogin, setIsLogin] = useState<boolean>(true);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState<boolean>(false);
  const [otpToken, setOtpToken] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);
  const [displayName, setDisplayName] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const { signIn, signUp, verifyOtp, resendOtp, signInWithGoogle } = useAuth();

  const handleSubmit = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!email.trim() || !password.trim()) {
      setErrorMessage('Por favor completa todos los campos.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (!isLogin) {
      if (!confirmPassword.trim()) {
        setErrorMessage('Por favor confirma tu contraseña.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Las contraseñas no coinciden.');
        return;
      }
    }

    setLoading(true);

    if (isLogin) {
      const { error } = await signIn(email.trim(), password);
      if (error) setErrorMessage(error);
    } else {
      const { error, session } = await signUp(email.trim(), password, displayName.trim());
      if (error) {
        setErrorMessage(error);
      } else if (!session) {
        // Registro creado pero requiere verificar OTP de 6 dígitos
        setIsVerifyingOtp(true);
        setSuccessMessage(`¡Se envió un código a ${email.trim()}! Revisa tu correo.`);
        setConfirmPassword('');
      }
    }

    setLoading(false);
  };

  const handleVerifyOtp = async () => {
    if (loading) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!otpToken.trim() || otpToken.trim().length < 6) {
      setErrorMessage('Por favor ingresa el código de verificación completo.');
      return;
    }

    setLoading(true);
    const { error } = await verifyOtp(email.trim(), otpToken.trim());
    if (error) {
      setErrorMessage(error);
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setLoading(true);

    const { error } = await resendOtp(email.trim());
    if (error) {
      setErrorMessage(error);
    } else {
      setSuccessMessage('¡Nuevo código enviado a tu correo!');
    }
    setLoading(false);
  };

  return (
    <LinearGradient
      colors={['#2A2A2A', '#121212', '#050505']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ flex: 1 }}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
          className="px-6 py-10"
          showsVerticalScrollIndicator={false}
        >
          {/* Header con Logo Oficial de OpiCar */}
          <View className="items-center mb-8">
            <Image
              source={require('../../assets/logo1.png')}
              style={{ width: 44, height: 44 }}
              resizeMode="contain"
              className="mb-2"
            />
            <View className="flex-row items-center justify-center">
              <Text className="text-3xl font-black text-[#F9F9F9] tracking-tight">Opi</Text>
              <Text className="text-3xl font-black text-[#C1121F] tracking-tight">Car</Text>
            </View>

            <Text className="text-xs text-[#A7A7A7] font-sans mt-1.5">
              {isVerifyingOtp
                ? 'Verifica el código enviado a tu correo'
                : isLogin
                ? 'Inicia sesión para continuar'
                : 'Crea tu cuenta para continuar'}
            </Text>
          </View>

          {/* Selector de Pestañas In-line (Iniciar sesión / Registrarse) */}
          {!isVerifyingOtp && (
            <View className="flex-row border-b border-[#262626] mb-6">
              <TouchableOpacity
                onPress={() => {
                  setIsLogin(true);
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className="pb-2.5 pr-4 flex-row flex-col items-center"
              >
                <Text
                  className={`text-sm font-sans font-bold ${
                    isLogin ? 'text-[#C1121F]' : 'text-[#A7A7A7]'
                  }`}
                >
                  Iniciar sesión
                </Text>
                {isLogin ? (
                  <View className="h-[2px] bg-[#C1121F] w-full mt-2 rounded-full" />
                ) : (
                  <View className="h-[2px] bg-transparent w-full mt-2" />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setIsLogin(false);
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className="pb-2.5 px-4 flex-row flex-col items-center"
              >
                <Text
                  className={`text-sm font-sans font-bold ${
                    !isLogin ? 'text-[#C1121F]' : 'text-[#A7A7A7]'
                  }`}
                >
                  Registrarse
                </Text>
                {!isLogin ? (
                  <View className="h-[2px] bg-[#C1121F] w-full mt-2 rounded-full" />
                ) : (
                  <View className="h-[2px] bg-transparent w-full mt-2" />
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* Superficie del Formulario */}
          <View className="w-full">
            {/* Formulario de Verificación OTP */}
            {isVerifyingOtp ? (
              <View className="bg-[#141414] border border-[#262626] rounded-2xl p-6">
                <Text className="text-xs font-sans text-[#A7A7A7] mb-1.5 uppercase text-center">
                  Código de verificación enviado a:
                </Text>
                <Text className="text-sm font-mono font-bold text-[#C1121F] mb-4 text-center">
                  {email}
                </Text>

                <TextInput
                  value={otpToken}
                  onChangeText={setOtpToken}
                  keyboardType="number-pad"
                  maxLength={8}
                  placeholder="123456"
                  placeholderTextColor="#525252"
                  className="bg-[#0A0A0A] text-[#F9F9F9] font-mono text-center text-2xl font-bold tracking-widest py-3 px-4 rounded-xl border border-[#262626] focus:border-[#C1121F] mb-6"
                />

                {successMessage && (
                  <View className="mb-4 p-3 bg-[#38B000]/15 border border-[#38B000]/40 rounded-xl flex-row items-center">
                    <Ionicons name="checkmark-circle-outline" size={16} color="#38B000" />
                    <Text className="text-xs text-[#F9F9F9] flex-1 ml-2 font-sans">
                      {successMessage}
                    </Text>
                  </View>
                )}

                {errorMessage && (
                  <View className="mb-4 p-3 bg-[#C1121F]/15 border border-[#C1121F]/40 rounded-xl flex-row items-center">
                    <Ionicons name="warning-outline" size={16} color="#C1121F" />
                    <Text className="text-xs text-[#F9F9F9] flex-1 ml-2 font-sans">
                      {errorMessage}
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  onPress={handleVerifyOtp}
                  disabled={loading}
                  className="bg-[#C1121F] active:bg-[#9E0D1B] py-3.5 rounded-xl items-center shadow-lg mb-3"
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text className="text-white font-sans font-bold text-sm uppercase">
                      Verificar e ingresar
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleResendOtp}
                  disabled={loading}
                  className="py-2 items-center mb-2"
                >
                  <Text className="text-xs font-sans text-[#A7A7A7] underline">
                    ¿No recibiste el código? Reenviar
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setIsVerifyingOtp(false);
                    setErrorMessage(null);
                    setSuccessMessage(null);
                  }}
                  className="py-2 items-center"
                >
                  <Text className="text-xs font-sans text-[#646464]">
                    ← Volver al formulario
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              /* Formulario Estándar de Login / Registro */
              <View>
                {/* Campo Nombre de Conductor (Solo en Registro) */}
                {!isLogin && (
                  <View className="mb-4">
                    <Text className="text-xs font-sans text-[#A7A7A7] mb-1.5 font-medium">
                      Nombre de Conductor
                    </Text>
                    <TextInput
                      value={displayName}
                      onChangeText={setDisplayName}
                      placeholder="Ej. FabianCartes"
                      placeholderTextColor="#525252"
                      className="bg-[#141414] text-[#F9F9F9] font-sans text-sm px-4 py-3 rounded-xl border border-[#262626] focus:border-[#C1121F]"
                    />
                  </View>
                )}

                {/* Campo Correo Electrónico */}
                <View className="mb-4">
                  <Text className="text-xs font-sans text-[#A7A7A7] mb-1.5 font-medium">
                    Correo electrónico
                  </Text>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="tu@email.com"
                    placeholderTextColor="#525252"
                    className="bg-[#141414] text-[#F9F9F9] font-sans text-sm px-4 py-3 rounded-xl border border-[#262626] focus:border-[#C1121F]"
                  />
                </View>

                {/* Campo Contraseña */}
                <View className={isLogin ? 'mb-5' : 'mb-4'}>
                  <Text className="text-xs font-sans text-[#A7A7A7] mb-1.5 font-medium">
                    Contraseña
                  </Text>
                  <View className="relative flex-row items-center">
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="••••••••"
                      placeholderTextColor="#525252"
                      className="flex-1 bg-[#141414] text-[#F9F9F9] font-sans text-sm pl-4 pr-12 py-3 rounded-xl border border-[#262626] focus:border-[#C1121F]"
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 p-1"
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color="#646464"
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Campo Confirmar Contraseña (Solo en Registro) */}
                {!isLogin && (
                  <View className="mb-5">
                    <Text className="text-xs font-sans text-[#A7A7A7] mb-1.5 font-medium">
                      Confirmar contraseña
                    </Text>
                    <View className="relative flex-row items-center">
                      <TextInput
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        secureTextEntry={!showConfirmPassword}
                        autoCapitalize="none"
                        autoCorrect={false}
                        placeholder="••••••••"
                        placeholderTextColor="#525252"
                        className="flex-1 bg-[#141414] text-[#F9F9F9] font-sans text-sm pl-4 pr-12 py-3 rounded-xl border border-[#262626] focus:border-[#C1121F]"
                      />
                      <TouchableOpacity
                        onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3.5 p-1"
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      >
                        <Ionicons
                          name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={18}
                          color="#646464"
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {/* Feedback de Éxito */}
                {successMessage && (
                  <View className="mb-4 p-3 bg-[#38B000]/15 border border-[#38B000]/40 rounded-xl flex-row items-center">
                    <Ionicons name="checkmark-circle-outline" size={16} color="#38B000" />
                    <Text className="text-xs text-[#F9F9F9] flex-1 ml-2 font-sans">
                      {successMessage}
                    </Text>
                  </View>
                )}

                {/* Feedback de Error */}
                {errorMessage && (
                  <View className="mb-4 p-3 bg-[#C1121F]/15 border border-[#C1121F]/40 rounded-xl flex-row items-center">
                    <Ionicons name="warning-outline" size={16} color="#C1121F" />
                    <Text className="text-xs text-[#F9F9F9] flex-1 ml-2 font-sans">
                      {errorMessage}
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  onPress={handleSubmit}
                  disabled={loading}
                  className="bg-[#C1121F] active:bg-[#9E0D1B] py-3.5 rounded-xl items-center shadow-lg"
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text className="text-white font-sans font-bold text-sm">
                      {isLogin ? 'Iniciar sesión' : 'Registrarse'}
                    </Text>
                  )}
                </TouchableOpacity>

                {/* Separador con "o" */}
                <View className="flex-row items-center my-6">
                  <View className="flex-1 h-[1px] bg-[#262626]" />
                  <Text className="text-xs font-sans text-[#646464] px-3">o</Text>
                  <View className="flex-1 h-[1px] bg-[#262626]" />
                </View>

                {/* Botón Google OAuth */}
                <TouchableOpacity
                  onPress={async () => {
                    setLoading(true);
                    setErrorMessage(null);
                    const { error } = await signInWithGoogle();
                    if (error) {
                      setErrorMessage(error);
                    }
                    setLoading(false);
                  }}
                  disabled={loading}
                  className="bg-[#141414] border border-[#262626] py-3 rounded-xl flex-row items-center justify-center active:bg-[#262626]"
                >
                  <Ionicons name="logo-google" size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
                  <Text className="text-white font-sans font-bold text-sm">
                    Continuar con Google
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
};


