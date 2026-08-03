import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { User, Session } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { makeRedirectUri } from 'expo-auth-session';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { supabase } from '../lib/supabase';
import { UserProfile, AuthState } from '../types/auth';

WebBrowser.maybeCompleteAuthSession();

interface AuthContextType extends AuthState {
  signUp: (email: string, password: string, displayName?: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signOut: () => Promise<{ error: string | null }>;
  updateProfile: (displayName: string, avatarUrl?: string) => Promise<{ error: string | null }>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Evitar canjear el mismo código PKCE múltiples veces si coinciden eventos concurrentes
  const processedCodes = useRef(new Set<string>());

  async function fetchProfile(userId: string) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (!error && data) {
        setProfile(data as UserProfile);
      } else {
        setProfile({
          id: userId,
          display_name: user?.email?.split('@')[0] || 'Conductor',
          avatar_url: null,
          bio: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
    } catch {
      // Ignorar errores no críticos
    }
  }

  // Manejador de código PKCE y tokens desde Deep Links
  const handleAuthUrl = async (url: string) => {
    if (!url) return;

    try {
      // Ignorar URLs que no contengan código o tokens de autenticación
      if (!url.includes('code=') && !url.includes('access_token=')) {
        return;
      }

      // Normalizar esquema (exp:// u opicar://) a http:// para parsing seguro con WHATWG URL
      const safeUrlStr = url
        .replace(/^exp:\/\//i, 'http://')
        .replace(/^opicar:\/\//i, 'http://');

      const urlObj = new URL(safeUrlStr);
      const searchParams = urlObj.searchParams;
      const hashParams = new URLSearchParams(
        urlObj.hash.startsWith('#') ? urlObj.hash.substring(1) : urlObj.hash
      );

      // 1. Manejo de Flujo PKCE (URL con ?code=...)
      const code = searchParams.get('code') || hashParams.get('code');
      if (code) {
        if (processedCodes.current.has(code)) {
          try {
            WebBrowser.dismissBrowser();
          } catch {}
          return;
        }

        processedCodes.current.add(code);
        const { error } = await supabase.auth.exchangeCodeForSession(code);

        try {
          WebBrowser.dismissBrowser();
        } catch {}

        if (error) {
          console.warn('Error al canjear código Supabase:', error.message);
        }
        return;
      }

      // 2. Manejo de Flujo Implícito Fallback (URL con #access_token=...)
      const accessToken = searchParams.get('access_token') || hashParams.get('access_token');
      const refreshToken = searchParams.get('refresh_token') || hashParams.get('refresh_token');

      if (accessToken && refreshToken) {
        await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        try {
          WebBrowser.dismissBrowser();
        } catch {}
      }
    } catch (err) {
      console.warn('Error al procesar URL de autenticación:', err);
    }
  };

  useEffect(() => {
    // Escuchar eventos de Deep Links entrantes
    const subscription = Linking.addEventListener('url', (event) => {
      handleAuthUrl(event.url);
    });

    Linking.getInitialURL().then((initialUrl) => {
      if (initialUrl) handleAuthUrl(initialUrl);
    });

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!isMounted) return;
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          fetchProfile(session.user.id);
        }
      })
      .catch((err) => {
        console.warn('Error fetching session:', err);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfile(session.user.id);
        try {
          WebBrowser.dismissBrowser();
        } catch {}
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  };

  const signUp = async (email: string, password: string, displayName?: string) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: displayName || email.split('@')[0],
          },
        },
      });

      if (error) {
        if (error.message.includes('already registered')) {
          return { error: 'Este correo electrónico ya está registrado.' };
        }
        if (error.message.includes('Password')) {
          return { error: 'La contraseña debe tener al menos 6 caracteres.' };
        }
        return { error: error.message };
      }

      if (data.user) {
        await fetchProfile(data.user.id);
      }

      return { error: null };
    } catch (err: any) {
      return { error: err?.message || 'Error inesperado al registrar usuario.' };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          return { error: 'Correo electrónico o contraseña incorrectos.' };
        }
        return { error: error.message };
      }

      if (data.user) {
        await fetchProfile(data.user.id);
      }

      return { error: null };
    } catch (err: any) {
      return { error: err?.message || 'Error al iniciar sesión.' };
    }
  };

  const signInWithGoogle = async () => {
    try {
      // En Expo Go (StoreClient) no debemos forzar el esquema 'opicar://', sino dejar que expo-auth-session
      // genere el URI 'exp://' para que Expo Go capture el deep link sin tirar la pantalla azul.
      const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
      const redirectUrl = makeRedirectUri(
        isExpoGo
          ? {}
          : {
              scheme: 'opicar',
              path: 'auth/callback',
            }
      );

      console.log('🔗 URL de Redirección usada:', redirectUrl, '| isExpoGo:', isExpoGo);

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          skipBrowserRedirect: true,
        },
      });

      if (error) {
        return { error: error.message };
      }

      if (!data?.url) {
        return { error: 'No se pudo obtener la URL de autenticación de Google.' };
      }

      const res = await WebBrowser.openAuthSessionAsync(data.url, redirectUrl);

      if (res.type === 'success' && res.url) {
        await handleAuthUrl(res.url);
      }

      return { error: null };
    } catch (err: any) {
      return { error: err?.message || 'Error durante la autenticación con Google.' };
    }
  };

  const signOut = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) return { error: error.message };
      setUser(null);
      setSession(null);
      setProfile(null);
      return { error: null };
    } catch (err: any) {
      return { error: err?.message || 'Error al cerrar sesión.' };
    }
  };

  const updateProfile = async (displayName: string, avatarUrl?: string) => {
    if (!user) return { error: 'No hay usuario autenticado.' };

    try {
      const updates = {
        id: user.id,
        display_name: displayName,
        avatar_url: avatarUrl || profile?.avatar_url || null,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase.from('profiles').upsert(updates);

      if (error) return { error: error.message };

      await fetchProfile(user.id);
      return { error: null };
    } catch (err: any) {
      return { error: err?.message || 'Error al actualizar perfil.' };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        signUp,
        signIn,
        signInWithGoogle,
        signOut,
        updateProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  }
  return context;
};
