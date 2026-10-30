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
import { ColorBendsBackground } from '../components/ColorBendsBackground';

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
    <View className="flex-1 bg-[#000000]">
      <ColorBendsBackground>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="flex-1"
        >
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
            className="px-5 py-6"
            showsVerticalScrollIndicator={false}
          >
            {/* Header con Isotipo logo5 Recortado Gigante Centrado */}
            <View className="items-center justify-center mb-6 pt-6">
              <Image
                source={require('../../assets/logo5.png')}
                style={{ width: 310, height: 95 }}
                resizeMode="contain"
              />
            </View>

            {/* Selector de Pestañas In-line (Iniciar sesión / Registrarse) */}
            {!isVerifyingOtp && (
              <View className="flex-row border-b border-[#262626] mb-6">
                <TouchableOpacity accessibilityRole="button"
                  onPress={() => {
                    setIsLogin(true);
                    setErrorMessage(null);
                    setSuccessMessage(null);
                  }}
                  className="pb-3 pr-5 flex-row flex-col items-center"
                >
                  <Text
                    className={`text-lg font-extrabold font-sans ${isLogin ? 'text-[#E6192E]' : 'text-[#A7A7A7]'
                      }`}
                  >
                    Iniciar sesión
                  </Text>
                  {isLogin ? (
                    <View className="h-[3px] bg-[#E6192E] w-full mt-2 rounded-full" />
                  ) : (
                    <View className="h-[3px] bg-transparent w-full mt-2" />
                  )}
                </TouchableOpacity>

                <TouchableOpacity accessibilityRole="button"
                  onPress={() => {
                    setIsLogin(false);
                    setErrorMessage(null);
                    setSuccessMessage(null);
                  }}
                  className="pb-3 px-5 flex-row flex-col items-center"
                >
                  <Text
                    className={`text-lg font-extrabold font-sans ${!isLogin ? 'text-[#E6192E]' : 'text-[#A7A7A7]'
                      }`}
                  >
                    Registrarse
                  </Text>
                  {!isLogin ? (
                    <View className="h-[3px] bg-[#E6192E] w-full mt-2 rounded-full" />
                  ) : (
                    <View className="h-[3px] bg-transparent w-full mt-2" />
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* Superficie del Formulario */}
            <View className="w-full">
              {/* Formulario de Verificación OTP */}
              {isVerifyingOtp ? (
                <View className="space-y-4">
                  {errorMessage && (
                    <View className="bg-[#E6192E]/15 border border-[#E6192E]/40 p-3.5 rounded-2xl mb-2">
                      <Text className="text-xs font-sans text-[#FF4500] text-center font-bold">
                        {errorMessage}
                      </Text>
                    </View>
                  )}

                  {successMessage && (
                    <View className="bg-[#38B000]/15 border border-[#38B000]/40 p-3.5 rounded-2xl mb-2">
                      <Text className="text-xs font-sans text-[#38B000] text-center font-bold">
                        {successMessage}
                      </Text>
                    </View>
                  )}

                  <View className="bg-[#141414] border border-[#2B2B2B] rounded-2xl p-4 flex-row items-center">
                    <Ionicons name="key-outline" size={20} color="#8A8A8A" style={{ marginRight: 12 }} />
                    <TextInput
                      value={otpToken}
                      onChangeText={setOtpToken}
                      placeholder="Código de 6 dígitos"
                      placeholderTextColor="#646464"
                      keyboardType="number-pad"
                      maxLength={6}
                      className="flex-1 text-[#F9F9F9] font-sans text-base p-0"
                    />
                  </View>

                  <TouchableOpacity accessibilityRole="button"
                    onPress={handleVerifyOtp}
                    disabled={loading}
                    className="bg-[#E6192E] active:bg-[#B80F1E] py-4 rounded-2xl items-center shadow-lg mt-2"
                  >
                    {loading ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text className="text-white font-sans text-sm font-bold uppercase tracking-wider">
                        Verificar Código
                      </Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity accessibilityRole="button"
                    onPress={handleResendOtp}
                    disabled={loading}
                    className="py-2 items-center"
                  >
                    <Text className="text-xs font-sans text-[#A7A7A7]">
                      ¿No recibiste el código? <Text className="text-[#E6192E] font-bold">Reenviar</Text>
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity accessibilityRole="button"
                    onPress={() => {
                      setIsVerifyingOtp(false);
                      setErrorMessage(null);
                      setSuccessMessage(null);
                    }}
                    className="py-1 items-center"
                  >
                    <Text className="text-xs font-sans text-[#646464]">
                      Volver
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                /* Formulario de Login / Registro Normal */
                <View className="space-y-4">
                  {errorMessage && (
                    <View className="bg-[#E6192E]/15 border border-[#E6192E]/40 p-3.5 rounded-2xl mb-2">
                      <Text className="text-xs font-sans text-[#FF4500] text-center font-bold">
                        {errorMessage}
                      </Text>
                    </View>
                  )}

                  {!isLogin && (
                    <View className="bg-[#141414] border border-[#2B2B2B] rounded-2xl p-4 flex-row items-center mb-3">
                      <Ionicons name="person-outline" size={20} color="#8A8A8A" style={{ marginRight: 12 }} />
                      <TextInput
                        value={displayName}
                        onChangeText={setDisplayName}
                        placeholder="Nombre de usuario"
                        placeholderTextColor="#646464"
                        autoCapitalize="words"
                        className="flex-1 text-[#F9F9F9] font-sans text-base p-0"
                      />
                    </View>
                  )}

                  <View className="bg-[#141414] border border-[#2B2B2B] rounded-2xl p-4 flex-row items-center mb-3">
                    <Ionicons name="mail-outline" size={20} color="#8A8A8A" style={{ marginRight: 12 }} />
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      placeholder="Correo electrónico"
                      placeholderTextColor="#646464"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      className="flex-1 text-[#F9F9F9] font-sans text-base p-0"
                    />
                  </View>

                  <View className="bg-[#141414] border border-[#2B2B2B] rounded-2xl p-4 flex-row items-center mb-3">
                    <Ionicons name="lock-closed-outline" size={20} color="#8A8A8A" style={{ marginRight: 12 }} />
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Contraseña"
                      placeholderTextColor="#646464"
                      secureTextEntry={!showPassword}
                      className="flex-1 text-[#F9F9F9] font-sans text-base p-0"
                    />
                    <TouchableOpacity accessibilityLabel="Mostrar u ocultar contraseña" accessibilityRole="button" onPress={() => setShowPassword(!showPassword)}>
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={20}
                        color="#8A8A8A"
                      />
                    </TouchableOpacity>
                  </View>

                  {!isLogin && (
                    <View className="bg-[#141414] border border-[#2B2B2B] rounded-2xl p-4 flex-row items-center mb-3">
                      <Ionicons name="shield-checkmark-outline" size={20} color="#8A8A8A" style={{ marginRight: 12 }} />
                      <TextInput
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        placeholder="Confirmar contraseña"
                        placeholderTextColor="#646464"
                        secureTextEntry={!showConfirmPassword}
                        className="flex-1 text-[#F9F9F9] font-sans text-base p-0"
                      />
                      <TouchableOpacity accessibilityLabel="Mostrar u ocultar confirmación de contraseña" accessibilityRole="button" onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
                        <Ionicons
                          name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={20}
                          color="#8A8A8A"
                        />
                      </TouchableOpacity>
                    </View>
                  )}

                  <TouchableOpacity accessibilityRole="button"
                    onPress={handleSubmit}
                    disabled={loading}
                    className="bg-[#E6192E] active:bg-[#B80F1E] py-4 rounded-2xl items-center shadow-lg mt-2 mb-4"
                  >
                    {loading ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text className="text-white font-sans text-sm font-bold uppercase tracking-wider">
                        {isLogin ? 'Iniciar Sesión' : 'Crear Cuenta'}
                      </Text>
                    )}
                  </TouchableOpacity>

                  {/* Separador Google */}
                  <View className="flex-row items-center my-3">
                    <View className="flex-1 h-[1px] bg-[#262626]" />
                    <Text className="text-xs font-sans text-[#646464] mx-4 uppercase">o</Text>
                    <View className="flex-1 h-[1px] bg-[#262626]" />
                  </View>

                  {/* Botón Iniciar Sesión con Google */}
                  <TouchableOpacity accessibilityRole="button"
                    onPress={async () => {
                      setLoading(true);
                      setErrorMessage(null);
                      const { error } = await signInWithGoogle();
                      if (error) setErrorMessage(error);
                      setLoading(false);
                    }}
                    disabled={loading}
                    className="bg-[#141414] border border-[#2B2B2B] active:bg-[#262626] py-3.5 rounded-2xl flex-row items-center justify-center space-x-3"
                  >
                    <Ionicons name="logo-google" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                    <Text className="text-white font-sans text-xs font-bold uppercase tracking-wider">
                      Continuar con Google
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </ColorBendsBackground>
    </View>
  );
};
