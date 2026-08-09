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
  signUp: (email: string, password: string, displayName?: string) => Promise<{ error: string | null; session?: Session | null }>;
  verifyOtp: (email: string, token: string) => Promise<{ error: string | null }>;
  resendOtp: (email: string) => Promise<{ error: string | null }>;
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

  async function fetchProfile(userId: string, authUser?: User | null) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (!error && data && data.display_name) {
        setProfile(data as UserProfile);
      } else {
        const activeUser = authUser || user;
        const defaultName =
          activeUser?.user_metadata?.display_name ||
          activeUser?.email?.split('@')[0] ||
          'Conductor';

        const fallbackProfile: UserProfile = {
          id: userId,
          display_name: defaultName,
          avatar_url: activeUser?.user_metadata?.avatar_url || null,
          bio: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        // Crear fila persistente en Supabase public.profiles si no existe
        await supabase.from('profiles').upsert({
          id: userId,
          display_name: defaultName,
          avatar_url: activeUser?.user_metadata?.avatar_url || null,
        });

        setProfile(fallbackProfile);
      }
    } catch {
      // Ignorar errores no críticos
    }
  }

  // Manejador de código PKCE y tokens desde Deep Links usando Linking.parse (compatible con Hermes JS engine)
  const handleAuthUrl = async (url: string) => {
    if (!url) return;

    try {
      const parsed = Linking.parse(url);
      const queryParams = parsed.queryParams || {};

      let code = (queryParams.code as string) || (queryParams['#code'] as string) || '';
      let accessToken = (queryParams.access_token as string) || (queryParams['#access_token'] as string) || '';
      let refreshToken = (queryParams.refresh_token as string) || (queryParams['#refresh_token'] as string) || '';

      if (!code && !accessToken && url.includes('#')) {
        const hashPart = url.split('#')[1];
        if (hashPart) {
          const hashParams = new URLSearchParams(hashPart);
          code = code || hashParams.get('code') || '';
          accessToken = accessToken || hashParams.get('access_token') || '';
          refreshToken = refreshToken || hashParams.get('refresh_token') || '';
        }
      }

      // 1. Manejo de Flujo PKCE (URL con ?code=...)
      if (code) {
        if (processedCodes.current.has(code)) {
          try {
            WebBrowser.dismissBrowser();
          } catch {}
          return;
        }

        processedCodes.current.add(code);

        // Verificar si la sesión ya fue establecida previamente
        const { data: existingSession } = await supabase.auth.getSession();
        if (existingSession?.session?.user) {
          setUser(existingSession.session.user);
          setSession(existingSession.session);
          await fetchProfile(existingSession.session.user.id, existingSession.session.user);
          try {
            WebBrowser.dismissBrowser();
          } catch {}
          return;
        }

        try {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (!error && data?.user) {
            setUser(data.user);
            setSession(data.session);
            await fetchProfile(data.user.id, data.user);
          }
        } catch (e) {
          // Fallback en caso de que el código ya haya sido procesado
          const { data: fallbackSession } = await supabase.auth.getSession();
          if (fallbackSession?.session?.user) {
            setUser(fallbackSession.session.user);
            setSession(fallbackSession.session);
            await fetchProfile(fallbackSession.session.user.id, fallbackSession.session.user);
          }
        }

        try {
          WebBrowser.dismissBrowser();
        } catch {}
        return;
      }

      // 2. Manejo de Flujo Implícito Fallback (URL con #access_token=...)
      if (accessToken && refreshToken) {
        try {
          const { data } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (data?.user) {
            setUser(data.user);
            setSession(data.session);
            await fetchProfile(data.user.id, data.user);
          }
        } catch (e) {
          console.warn('Error al establecer sesión implícita:', e);
        }

        try {
          WebBrowser.dismissBrowser();
        } catch {}
      }
    } catch (err) {
      console.warn('Error al procesar URL de autenticación con Linking.parse:', err);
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
          fetchProfile(session.user.id, session.user);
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
        fetchProfile(session.user.id, session.user);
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
      await fetchProfile(user.id, user);
    }
  };

  const signUp = async (email: string, password: string, displayName?: string) => {
    try {
      const cleanEmail = email.toLowerCase().trim();
      console.log('📝 Intentando registrar:', cleanEmail);

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            display_name: displayName || cleanEmail.split('@')[0],
          },
        },
      });

      console.log('📝 Resultado Supabase signUp:', {
        userId: data?.user?.id,
        hasSession: !!data?.session,
        identitiesCount: data?.user?.identities?.length,
        error: error?.message,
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

      // Si Supabase devuelve un usuario pero la lista de identidades está vacía, el correo YA EXISTÍA en Supabase.
      if (data.user && data.user.identities && data.user.identities.length === 0) {
        return { error: 'Este correo electrónico ya está registrado. Por favor inicia sesión con tu contraseña o ingresa con Google.' };
      }

      if (data.user && data.session) {
        await fetchProfile(data.user.id, data.user);
        setUser(data.user);
        setSession(data.session);
      }

      return { error: null, session: data.session };
    } catch (err: any) {
      return { error: err?.message || 'Error inesperado al registrar usuario.' };
    }
  };

  const verifyOtp = async (email: string, token: string) => {
    try {
      const cleanEmail = email.toLowerCase().trim();
      const cleanToken = token.trim();
      console.log('🔑 Verificando OTP para:', cleanEmail, 'Token:', cleanToken);

      const { data, error } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: cleanToken,
        type: 'signup',
      });

      if (error) {
        console.error('Error al verificar OTP:', error);
        return { error: 'El código ingresado es incorrecto o ha expirado.' };
      }

      if (data.user && data.session) {
        setUser(data.user);
        setSession(data.session);
        await fetchProfile(data.user.id, data.user);
      }

      return { error: null };
    } catch (err: any) {
      return { error: err?.message || 'Error al verificar el código.' };
    }
  };

  const resendOtp = async (email: string) => {
    try {
      const cleanEmail = email.toLowerCase().trim();
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: cleanEmail,
      });

      if (error) {
        return { error: error.message };
      }

      return { error: null };
    } catch (err: any) {
      return { error: err?.message || 'Error al reenviar el código.' };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const cleanEmail = email.toLowerCase().trim();
      console.log('🔑 Intentando iniciar sesión:', cleanEmail);

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      console.log('🔑 Resultado Supabase signIn:', {
        userId: data?.user?.id,
        hasSession: !!data?.session,
        error: error?.message,
      });

      if (error) {
        if (error.message.includes('Email not confirmed')) {
          return { error: 'Por favor confirma tu correo electrónico desde el mensaje enviado a tu email antes de iniciar sesión.' };
        }
        if (error.message.includes('Invalid login credentials')) {
          return { error: 'Correo electrónico o contraseña incorrectos. Si creaste la cuenta recién, revisa tu bandeja de correo para verificar tu email.' };
        }
        return { error: error.message };
      }

      if (data.user) {
        await fetchProfile(data.user.id, data.user);
      }

      return { error: null };
    } catch (err: any) {
      return { error: err?.message || 'Error al iniciar sesión.' };
    }
  };

  const signInWithGoogle = async () => {
    try {
      const redirectUrl = makeRedirectUri({
        path: 'auth/callback',
      });

      console.log('🔗 URL de Redirección usada:', redirectUrl);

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

      const res = await WebBrowser.openAuthSessionAsync(data.url, redirectUrl, {
        showInRecents: true,
      });

      if (res.type === 'success' && res.url) {
        await handleAuthUrl(res.url);
      }

      // Verificación de respaldo inmediata tras cerrar el navegador
      const { data: postAuth } = await supabase.auth.getSession();
      if (postAuth?.session?.user) {
        setUser(postAuth.session.user);
        setSession(postAuth.session);
        await fetchProfile(postAuth.session.user.id, postAuth.session.user);
      }

      return { error: null };
    } catch (err: any) {
      console.error('Error durante signInWithGoogle:', err);
      return { error: err?.message || 'Error durante la autenticación con Google.' };
    }
  };

  const signOut = async () => {
    try {
      processedCodes.current.clear();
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

      // 1. Actualizar tabla public.profiles
      const { error: profileError } = await supabase.from('profiles').upsert(updates);

      if (profileError) return { error: profileError.message };

      // 2. Sincronizar metadata de Supabase Auth para que se conserve al hacer nuevo login u OAuth
      await supabase.auth.updateUser({
        data: { display_name: displayName },
      });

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
        verifyOtp,
        resendOtp,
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
