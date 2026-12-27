import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { Lock, UserPlus } from 'lucide-react';
import { useAuth, useAppConfig } from '@/contexts';
import { authService } from '@/features/authentication/services/authService';
import { getErrorMessage } from '@/services/api';
import { Banner, Button, Card, Input } from '@/components/ui';
import { BrandLogo } from '@/components/shared';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(4, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name'),
  organizationName: z.string().trim().max(80).optional(),
  email: z.string().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[a-zA-Z]/, 'Password must contain a letter')
    .regex(/\d/, 'Password must contain a number'),
  inviteCode: z.string().trim().optional(),
});

type LoginForm = z.infer<typeof loginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;

export function LoginPage() {
  const { login, register: registerAccount } = useAuth();
  const { config } = useAppConfig();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [registrationEnabled, setRegistrationEnabled] = useState(false);
  const [inviteCodeRequired, setInviteCodeRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fullLogoFailed, setFullLogoFailed] = useState(false);

  useEffect(() => {
    let active = true;
    authService
      .fetchAuthConfig()
      .then((cfg) => {
        if (!active) return;
        setRegistrationEnabled(Boolean(cfg.registrationEnabled));
        setInviteCodeRequired(Boolean(cfg.inviteCodeRequired));
      })
      .catch(() => {
        // Keep registration hidden on failure (fail closed)
      });
    return () => {
      active = false;
    };
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: config.auth.defaultEmail, password: '' },
  });

  const {
    register: registerField,
    handleSubmit: handleRegisterSubmit,
    formState: { errors: regErrors, isSubmitting: isRegistering },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', organizationName: '', email: '', password: '' },
  });

  const onSubmit = async (values: LoginForm) => {
    setError(null);
    try {
      const loggedIn = await login(values.email, values.password);
      if (loggedIn?.canManageBranding && loggedIn?.branding?.needsOnboarding) {
        navigate('/onboarding/branding', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (e) {
      setError(getErrorMessage(e));
    }
  };

  const onRegister = async (values: RegisterForm) => {
    setError(null);
    try {
      const created = await registerAccount({
        name: values.name,
        email: values.email,
        password: values.password,
        organizationName: values.organizationName || undefined,
        inviteCode: values.inviteCode || undefined,
      });
      if (created?.canManageBranding && created?.branding?.needsOnboarding) {
        navigate('/onboarding/branding', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (e) {
      setError(getErrorMessage(e));
    }
  };

  const useFullLogo = Boolean(config.logoFull) && !fullLogoFailed;

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-gradient-to-br from-brand-50 via-canvas to-sage-100 p-4 dark:from-sage-800 dark:via-canvas dark:to-brand-950/40">
      <Card padding="lg" className="w-full max-w-md shadow-lg sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          {useFullLogo ? (
            <>
              <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-black/5">
                <img
                  src={config.logoFull}
                  alt={config.companyName}
                  onError={() => setFullLogoFailed(true)}
                  className="h-32 w-auto object-contain sm:h-36"
                />
              </div>
              <h1 className="sr-only">{config.appName}</h1>
              <p className="mt-3 text-xs font-medium tracking-wide text-slate-600 dark:text-slate-400">
                {config.tagline}
              </p>
            </>
          ) : (
            <>
              <BrandLogo size="lg" variant={config.logo ? 'mark' : 'icon'} decorative />
              <h1 className="mt-4 font-serif text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {config.appName}
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{config.tagline}</p>
            </>
          )}
        </div>

        {error && <Banner type="error" message={error} onClose={() => setError(null)} />}

        {mode === 'login' ? (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input
              label="Owner Email"
              type="email"
              autoComplete="email"
              placeholder={config.auth.emailPlaceholder}
              error={errors.email?.message}
              {...register('email')}
            />

            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              error={errors.password?.message}
              {...register('password')}
            />

            <Button
              type="submit"
              fullWidth
              size="lg"
              loading={isSubmitting}
              leftIcon={<Lock className="h-4 w-4" />}
            >
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit(onRegister)} className="space-y-4">
            <Input
              label="Full Name"
              autoComplete="name"
              placeholder="e.g. Rajesh Sharma"
              error={regErrors.name?.message}
              {...registerField('name')}
            />

            <Input
              label="PG / Organization Name (optional)"
              placeholder="e.g. Skyline Coliving"
              error={regErrors.organizationName?.message}
              {...registerField('organizationName')}
            />

            <Input
              label="Work Email"
              type="email"
              autoComplete="email"
              placeholder={config.auth.emailPlaceholder}
              error={regErrors.email?.message}
              {...registerField('email')}
            />

            <Input
              label="Password"
              type="password"
              autoComplete="new-password"
              placeholder="Min 8 characters with letters & numbers"
              error={regErrors.password?.message}
              {...registerField('password')}
            />

            {inviteCodeRequired && (
              <Input
                label="Invite Code"
                placeholder="Enter organization invite code"
                error={regErrors.inviteCode?.message}
                {...registerField('inviteCode')}
              />
            )}

            <Button
              type="submit"
              fullWidth
              size="lg"
              loading={isRegistering}
              leftIcon={<UserPlus className="h-4 w-4" />}
            >
              {isRegistering ? 'Creating workspace...' : 'Create PG Workspace'}
            </Button>
          </form>
        )}

        {registrationEnabled && (
          <div className="mt-5 text-center text-xs text-slate-600 dark:text-slate-400">
            {mode === 'login' ? (
              <>
                New PG organization?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('register');
                  }}
                  className="font-semibold text-brand-600 hover:underline dark:text-brand-300"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('login');
                  }}
                  className="font-semibold text-brand-600 hover:underline dark:text-brand-300"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        )}

        {config.auth.demoCredentialsHint && (
          <div className="mt-6 rounded-button bg-surface-muted p-3 text-center text-xs text-slate-600 dark:text-slate-400">
            {config.auth.demoCredentialsHint}
          </div>
        )}
      </Card>
    </div>
  );
}
