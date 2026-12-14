import { createBrowserRouter, type RouteObject } from 'react-router';
import { RequireAnonymous, RequireAuth } from '@/shared/auth/require-auth';
import { FEATURES } from '@/shared/permissions/permissions';
import { RequireCan } from '@/shared/permissions/guards';
import { AppShell } from './layouts/app-shell';
import { AuthLayout } from './layouts/auth-layout';
import { NotFoundPage, RouteError } from './route-error';

/**
 * Pages du back-office (DAT §13) : une adresse par écran, chargées par fonctionnalité et gardées
 * par droits. Le serveur reste seul juge (403 / 404 hors périmètre).
 */
export const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    children: [
      {
        element: <RequireAnonymous />,
        children: [
          {
            element: <AuthLayout />,
            children: [
              {
                path: 'login',
                lazy: () =>
                  import('@/features/auth/login-page').then((m) => ({ Component: m.LoginPage })),
              },
              {
                path: 'login/verify',
                lazy: () =>
                  import('@/features/auth/verify-page').then((m) => ({ Component: m.VerifyPage })),
              },
            ],
          },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              {
                errorElement: <RouteError />,
                children: [
                  {
                    index: true,
                    lazy: () =>
                      import('@/features/home/home-page').then((m) => ({ Component: m.HomePage })),
                  },
                  {
                    path: 'notifications',
                    lazy: () =>
                      import('@/features/notifications/notifications-page').then((m) => ({
                        Component: m.NotificationsPage,
                      })),
                  },
                  {
                    path: 'account',
                    lazy: () =>
                      import('@/features/account/account-page').then((m) => ({
                        Component: m.AccountPage,
                      })),
                  },
                  {
                    path: 'admin',
                    element: <RequireCan feature={FEATURES.access} level="READ" />,
                    children: [
                      {
                        path: 'users',
                        lazy: () =>
                          import('@/features/admin/users/users-page').then((m) => ({
                            Component: m.UsersPage,
                          })),
                      },
                      {
                        path: 'users/new',
                        element: <RequireCan feature={FEATURES.access} level="APPROVE" />,
                        children: [
                          {
                            index: true,
                            lazy: () =>
                              import('@/features/admin/users/user-create-page').then((m) => ({
                                Component: m.UserCreatePage,
                              })),
                          },
                        ],
                      },
                      {
                        path: 'users/:id',
                        lazy: () =>
                          import('@/features/admin/users/user-detail-page').then((m) => ({
                            Component: m.UserDetailPage,
                          })),
                      },
                      {
                        path: 'roles',
                        lazy: () =>
                          import('@/features/admin/roles/roles-page').then((m) => ({
                            Component: m.RolesPage,
                          })),
                      },
                      {
                        path: 'roles/new',
                        element: <RequireCan feature={FEATURES.access} level="APPROVE" />,
                        children: [
                          {
                            index: true,
                            lazy: () =>
                              import('@/features/admin/roles/role-page').then((m) => ({
                                Component: m.RoleCreatePage,
                              })),
                          },
                        ],
                      },
                      {
                        path: 'roles/:id',
                        lazy: () =>
                          import('@/features/admin/roles/role-page').then((m) => ({
                            Component: m.RoleEditPage,
                          })),
                      },
                    ],
                  },
                  {
                    path: 'accounts',
                    element: <RequireCan feature={FEATURES.accounts} level="READ" />,
                    children: [
                      {
                        index: true,
                        lazy: () =>
                          import('@/features/accounts/accounts-page').then((m) => ({
                            Component: m.AccountsPage,
                          })),
                      },
                      {
                        path: 'new',
                        element: <RequireCan feature={FEATURES.accounts} level="WRITE" />,
                        children: [
                          {
                            index: true,
                            lazy: () =>
                              import('@/features/accounts/account-create-page').then((m) => ({
                                Component: m.AccountCreatePage,
                              })),
                          },
                        ],
                      },
                      {
                        path: ':id',
                        lazy: () =>
                          import('@/features/accounts/account-detail-page').then((m) => ({
                            Component: m.AccountDetailPage,
                          })),
                      },
                    ],
                  },
                  {
                    path: 'geo/governorates',
                    lazy: () =>
                      import('@/features/admin/geo/governorates-page').then((m) => ({
                        Component: m.GovernoratesPage,
                      })),
                  },
                  {
                    path: 'geo/governorates/:code',
                    lazy: () =>
                      import('@/features/admin/geo/governorate-page').then((m) => ({
                        Component: m.GovernoratePage,
                      })),
                  },
                  {
                    path: 'geo/branches',
                    lazy: () =>
                      import('@/features/admin/geo/branches-page').then((m) => ({
                        Component: m.BranchesPage,
                      })),
                  },
                  {
                    path: 'geo/branches/:id',
                    lazy: () =>
                      import('@/features/admin/geo/branch-page').then((m) => ({
                        Component: m.BranchPage,
                      })),
                  },
                  {
                    path: 'circuits',
                    element: <RequireCan feature={FEATURES.circuits} level="READ" />,
                    children: [
                      {
                        index: true,
                        lazy: () =>
                          import('@/features/admin/geo/circuits-page').then((m) => ({
                            Component: m.CircuitsPage,
                          })),
                      },
                      {
                        path: ':id',
                        lazy: () =>
                          import('@/features/admin/geo/circuit-page').then((m) => ({
                            Component: m.CircuitPage,
                          })),
                      },
                    ],
                  },
                  { path: '*', element: <NotFoundPage /> },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
