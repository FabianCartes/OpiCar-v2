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
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';

export const AuthScreen: React.FC = () => {
  const [isLogin, setIsLogin] = useState<boolean>(true);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [displayName, setDisplayName] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { signIn, signUp, signInWithGoogle } = useAuth();

  const handleSubmit = async () => {
    setErrorMessage(null);

    if (!email.trim() || !password.trim()) {
      setErrorMessage('Por favor completa todos los campos.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setLoading(true);

    if (isLogin) {
      const { error } = await signIn(email.trim(), password);
      if (error) setErrorMessage(error);
    } else {
      const { error } = await signUp(email.trim(), password, displayName.trim());
      if (error) setErrorMessage(error);
    }

    setLoading(false);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1 bg-[#000000]"
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} className="px-6 py-12">
        {/* Logo / Header */}
        <View className="items-center mb-8">
          <Text className="text-4xl font-extrabold tracking-widest text-[#E85002] font-mono">
            OPICAR
          </Text>
          <Text className="text-xs text-[#A7A7A7] font-mono mt-1 tracking-wider">
            {isLogin ? '[ INICIAR SESIÓN ]' : '[ CREAR CUENTA ]'}
          </Text>
        </View>

        {/* Tab Toggle Login / Register */}
        <View className="flex-row bg-[#333333] p-1 rounded-xl mb-6">
          <TouchableOpacity
            onPress={() => {
              setIsLogin(true);
              setErrorMessage(null);
            }}
            className={`flex-1 py-2.5 rounded-lg items-center ${
              isLogin ? 'bg-[#E85002]' : 'bg-transparent'
            }`}
          >
            <Text className={`font-mono text-xs font-bold ${isLogin ? 'text-white' : 'text-[#A7A7A7]'}`}>
              INGRESAR
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setIsLogin(false);
              setErrorMessage(null);
            }}
            className={`flex-1 py-2.5 rounded-lg items-center ${
              !isLogin ? 'bg-[#E85002]' : 'bg-transparent'
            }`}
          >
            <Text className={`font-mono text-xs font-bold ${!isLogin ? 'text-white' : 'text-[#A7A7A7]'}`}>
              REGISTRARSE
            </Text>
          </TouchableOpacity>
        </View>

        {/* Card Form Surface */}
        <View className="bg-[#333333]/60 border border-[#333333] rounded-2xl p-6 shadow-2xl">
          {/* Display Name Input (Only on Register) */}
          {!isLogin && (
            <View className="mb-4">
              <Text className="text-xs font-mono text-[#A7A7A7] mb-1.5 uppercase">
                Nombre de Conductor
              </Text>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Ej. FabianCartes"
                placeholderTextColor="#646464"
                className="bg-[#000000] text-[#F9F9F9] font-mono text-sm px-4 py-3 rounded-xl border border-[#333333] focus:border-[#E85002]"
              />
            </View>
          )}

          {/* Email Input */}
          <View className="mb-4">
            <Text className="text-xs font-mono text-[#A7A7A7] mb-1.5 uppercase">
              Correo Electrónico
            </Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="tu@email.com"
              placeholderTextColor="#646464"
              className="bg-[#000000] text-[#F9F9F9] font-mono text-sm px-4 py-3 rounded-xl border border-[#333333] focus:border-[#E85002]"
            />
          </View>

          {/* Password Input */}
          <View className="mb-6">
            <Text className="text-xs font-mono text-[#A7A7A7] mb-1.5 uppercase">
              Contraseña
            </Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor="#646464"
              className="bg-[#000000] text-[#F9F9F9] font-mono text-sm px-4 py-3 rounded-xl border border-[#333333] focus:border-[#E85002]"
            />
          </View>

          {/* Error Feedback */}
          {errorMessage && (
            <View className="mb-4 p-3 bg-[#C1121F]/20 border border-[#C1121F]/60 rounded-xl">
              <Text className="text-xs font-mono text-[#F9F9F9] text-center">
                ⚠️ {errorMessage}
              </Text>
            </View>
          )}

          {/* Primary CTA Button */}
          <TouchableOpacity
            onPress={handleSubmit}
            disabled={loading}
            className="bg-[#E85002] active:bg-[#C1121F] py-3.5 rounded-xl items-center shadow-lg"
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-white font-mono font-bold text-sm tracking-wider uppercase">
                {isLogin ? 'INICIAR SESIÓN' : 'CREAR MI CUENTA'}
              </Text>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View className="flex-row items-center my-6">
            <View className="flex-1 h-[1px] bg-[#333333]" />
            <Text className="text-xs font-mono text-[#646464] px-3">O</Text>
            <View className="flex-1 h-[1px] bg-[#333333]" />
          </View>

          {/* Social Google OAuth Button */}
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
            className="bg-[#000000] border border-[#333333] py-3 rounded-xl flex-row items-center justify-center space-x-2 active:bg-[#333333]"
          >
            <Text className="text-white font-mono font-bold text-xs uppercase">
              🌐 Continuar con Google
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
