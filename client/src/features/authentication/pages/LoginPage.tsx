import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useAuth, useAppConfig } from '@/contexts';
import { getErrorMessage } from '@/services/api';
import { Banner, Button, Card, Input } from '@/components/ui';
import { BrandLogo } from '@/components/shared';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(4, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const { config } = useAppConfig();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [fullLogoFailed, setFullLogoFailed] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: config.auth.defaultEmail, password: '' },
  });

  const onSubmit = async (values: LoginForm) => {
    setError(null);
    try {
      await login(values.email, values.password);
      navigate('/', { replace: true });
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

        {config.auth.demoCredentialsHint && (
          <div className="mt-6 rounded-button bg-surface-muted p-3 text-center text-xs text-slate-600 dark:text-slate-400">
            {config.auth.demoCredentialsHint}
          </div>
        )}
      </Card>
    </div>
  );
}
