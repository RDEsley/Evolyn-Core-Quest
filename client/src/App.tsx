import { Suspense, useEffect, useState, type ComponentType } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from '@/context/AuthContext';
import { BootReadinessProvider } from '@/context/boot-readiness';
import { AchievementProvider } from '@/context/AchievementContext';
import { AppDataProvider } from '@/components/auth/AppDataProvider';
import { AppBootGate } from '@/components/auth/AppBootGate';
import { ProtectedRoute, PublicOnlyRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageLoader } from '@/components/ui/PageLoader';
import { RouteErrorBoundary } from '@/components/routing/RouteErrorBoundary';
import { PwaInstallProvider } from '@/context/PwaInstallContext';
import { AppUpdateProvider } from '@/context/AppUpdateContext';
import { AppUpdateBanner } from '@/components/updates/AppUpdateBanner';
import { NotificationPermissionProvider } from '@/context/NotificationPermissionContext';
import { lazyWithRecovery } from '@/lib/lazy-with-recovery';
import { ConfirmationDialogProvider } from '@/context/ConfirmationDialogContext';
import { RANKINGS_ENABLED } from '@shared/feature-flags';
import { useAuth } from '@/hooks/useAuth';
import { setCurrentPet } from '@/lib/pet-store';

function recoverLazy<T extends ComponentType<unknown>>(
  moduleId: string,
  importer: () => Promise<Record<string, T>>,
  exportName: string,
) {
  return lazyWithRecovery(moduleId, async () => {
    const mod = await importer();
    return { default: mod[exportName] };
  });
}

const AuthScenePage = recoverLazy('AuthScenePage', () => import('@/pages/AuthScenePage'), 'AuthScenePage');
const OnboardingPage = recoverLazy('OnboardingPage', () => import('@/pages/OnboardingPage'), 'OnboardingPage');
const DashboardPage = recoverLazy('DashboardPage', () => import('@/pages/DashboardPage'), 'DashboardPage');
const LibraryPage = recoverLazy('LibraryPage', () => import('@/pages/LibraryPage'), 'LibraryPage');
const TrainingPage = recoverLazy('TrainingPage', () => import('@/pages/TrainingPage'), 'TrainingPage');
const LeaderboardPage = recoverLazy(
  'LeaderboardPage',
  () => import('@/pages/LeaderboardPage'),
  'LeaderboardPage',
);
const ProfilePage = recoverLazy('ProfilePage', () => import('@/pages/ProfilePage'), 'ProfilePage');
const PublicProfilePage = recoverLazy(
  'PublicProfilePage',
  () => import('@/pages/PublicProfilePage'),
  'PublicProfilePage',
);
const SettingsPage = recoverLazy('SettingsPage', () => import('@/pages/SettingsPage'), 'SettingsPage');
const RecordsPage = recoverLazy('RecordsPage', () => import('@/pages/RecordsPage'), 'RecordsPage');
const PlayerPage = recoverLazy('PlayerPage', () => import('@/pages/PlayerPage'), 'PlayerPage');
const AdminPage = recoverLazy('AdminPage', () => import('@/pages/AdminPage'), 'AdminPage');
const RoutinePage = recoverLazy('RoutinePage', () => import('@/pages/RoutinePage'), 'RoutinePage');
const NutritionPage = recoverLazy('NutritionPage', () => import('@/pages/NutritionPage'), 'NutritionPage');
const RemindersPage = recoverLazy('RemindersPage', () => import('@/pages/RemindersPage'), 'RemindersPage');
/** Laboratório de design: fora do bundle de produção. */
const DesignLabPage = import.meta.env.DEV
  ? recoverLazy('DesignLabPage', () => import('@/pages/DesignLabPage'), 'DesignLabPage')
  : null;

function LazyPage({ children }: { children: React.ReactNode }) {
  const [retryKey, setRetryKey] = useState(0);
  return (
    <RouteErrorBoundary key={retryKey} onRetry={() => setRetryKey((value) => value + 1)}>
      <Suspense
        fallback={<PageLoader />}
      >
        {children}
      </Suspense>
    </RouteErrorBoundary>
  );
}

/** Redireciona preservando query string e hash (links de notificação antigos). */
function RedirectKeepingQuery({ to }: { to: string }) {
  const { search, hash, state } = useLocation();
  return <Navigate to={`${to}${search}${hash}`} state={state} replace />;
}

/** O pet escolhido vale para o app inteiro (loading, avisos, Player, tutorial), em qualquer rota. */
function PetSync() {
  const { user } = useAuth();
  const pet = user?.cosmeticos?.pet_equipado;
  useEffect(() => {
    if (user) setCurrentPet(pet);
  }, [user, pet]);
  return null;
}

/** Link de convite `/u/<id>` aberto dentro do app instalado: vai direto ao perfil. */
function ShareLinkRedirect() {
  const { userId } = useParams();
  return <Navigate to={userId ? `/perfil/${userId}` : '/'} replace />;
}

/** Cada destino começa no topo, inclusive quando o navegador restaura a posição anterior. */
function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.querySelector('main')?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return null;
}

/** Framer Motion segue a preferência de acessibilidade do sistema. */
function MotionPreferenceGate({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export default function App() {
  return (
    <PwaInstallProvider>
      <AppUpdateProvider>
      <BrowserRouter>
        <ConfirmationDialogProvider>
        <ScrollToTop />
        <AuthProvider>
          <PetSync />
          <NotificationPermissionProvider>
          <BootReadinessProvider>
          <AppBootGate>
            <MotionPreferenceGate>
              <AchievementProvider>
                <AppUpdateBanner />
                <Routes>
                  {DesignLabPage ? (
                    <Route
                      path="design-lab"
                      element={
                        <LazyPage>
                          <DesignLabPage />
                        </LazyPage>
                      }
                    />
                  ) : null}
                  <Route element={<PublicOnlyRoute />}>
                    <Route
                      path="welcome"
                      element={
                        <LazyPage>
                          <AuthScenePage />
                        </LazyPage>
                      }
                    />
                    <Route
                      path="login"
                      element={
                        <LazyPage>
                          <AuthScenePage />
                        </LazyPage>
                      }
                    />
                    <Route
                      path="register"
                      element={
                        <LazyPage>
                          <AuthScenePage />
                        </LazyPage>
                      }
                    />
                  </Route>

                  <Route element={<ProtectedRoute />}>
                    <Route element={<AppDataProvider />}>
                      <Route
                        path="onboarding"
                        element={
                          <LazyPage>
                            <OnboardingPage />
                          </LazyPage>
                        }
                      />
                      <Route element={<AppLayout />}>
                        <Route
                          index
                          element={
                            <LazyPage>
                              <DashboardPage />
                            </LazyPage>
                          }
                        />
                        <Route
                          path="biblioteca"
                          element={
                            <LazyPage>
                              <LibraryPage />
                            </LazyPage>
                          }
                        />
                        <Route
                          path="rotina"
                          element={
                            <LazyPage>
                              <RoutinePage />
                            </LazyPage>
                          }
                        />
                        <Route path="atividades" element={<RedirectKeepingQuery to="/rotina" />} />
                        <Route
                          path="lembretes"
                          element={
                            <LazyPage>
                              <RemindersPage />
                            </LazyPage>
                          }
                        />
                        <Route path="myplant/*" element={<Navigate to="/" replace />} />
                        <Route
                          path="alimentacao"
                          element={
                            <LazyPage>
                              <NutritionPage />
                            </LazyPage>
                          }
                        />
                        <Route path="exploracao/*" element={<Navigate to="/" replace />} />
                        <Route
                          path="treino"
                          element={
                            <LazyPage>
                              <TrainingPage />
                            </LazyPage>
                          }
                        />
                        <Route path="construtor" element={<Navigate to="/treino" replace />} />
                        <Route path="progresso/niveis" element={<Navigate to="/perfil" replace />} />
                        <Route
                          path="ranking"
                          element={RANKINGS_ENABLED ? <LazyPage><LeaderboardPage /></LazyPage> : <Navigate to="/treino" replace />}
                        />
                        <Route
                          path="perfil"
                          element={
                            <LazyPage>
                              <ProfilePage />
                            </LazyPage>
                          }
                        />
                        <Route
                          path="perfil/:userId"
                          element={
                            <LazyPage>
                              <PublicProfilePage />
                            </LazyPage>
                          }
                        />
                        <Route path="u/:userId" element={<ShareLinkRedirect />} />
                        <Route path="amigos" element={<Navigate to="/perfil?tab=amigos" replace />} />
                        <Route
                          path="configuracoes"
                          element={
                            <LazyPage>
                              <SettingsPage />
                            </LazyPage>
                          }
                        />
                        <Route path="conquistas" element={<Navigate to="/perfil?tab=conquistas" replace />} />
                        <Route
                          path="recordes"
                          element={
                            <LazyPage>
                              <RecordsPage />
                            </LazyPage>
                          }
                        />
                        <Route
                          path="admin"
                          element={
                            <LazyPage>
                              <AdminPage />
                            </LazyPage>
                          }
                        />
                        <Route path="rotina/:routineId" element={<Navigate to="/rotina" replace />} />
                        <Route path="atividades-player" element={<Navigate to="/rotina" replace />} />
                      </Route>
                      <Route
                        path="player"
                        element={
                          <LazyPage>
                            <PlayerPage />
                          </LazyPage>
                        }
                      />
                    </Route>
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AchievementProvider>
            </MotionPreferenceGate>
          </AppBootGate>
          </BootReadinessProvider>
          </NotificationPermissionProvider>
        </AuthProvider>
        </ConfirmationDialogProvider>
      </BrowserRouter>
      </AppUpdateProvider>
    </PwaInstallProvider>
  );
}
