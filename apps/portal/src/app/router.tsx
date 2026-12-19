import { createBrowserRouter, type RouteObject } from 'react-router';
import { RequireAnonymous, RequireAuth } from '@/shared/auth/require-auth';
import { AppShell } from './layouts/app-shell';
import { AuthLayout } from './layouts/auth-layout';
import { NotFoundPage, RouteError } from './route-error';

/**
 * Pages du portail (DAT §13) : une adresse par écran, chargées par fonctionnalité. Les écrans
 * métier (colis, ramassages, retours, Bank…) viendront avec leurs modules, gardés par droits et
 * offre ; le serveur reste seul juge (403 / 404 hors périmètre).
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
                    // DS-03 §4, DS-04 §4 : création d'un colis (brouillon EXCR), `parcels` Édition
                    path: 'parcels/new',
                    lazy: () =>
                      import('@/features/parcel-create/parcel-create-page').then((m) => ({
                        Component: m.ParcelCreateRoute,
                      })),
                  },
                  {
                    // DS-03 §5 : gestion des colis du compte (onglets, filtres, pages)
                    path: 'parcels',
                    lazy: () =>
                      import('@/features/parcels/parcels-page').then((m) => ({
                        Component: m.ParcelsRoute,
                      })),
                  },
                  {
                    path: 'parcels/:ref',
                    lazy: () =>
                      import('@/features/parcels/parcel-detail-page').then((m) => ({
                        Component: m.ParcelDetailRoute,
                      })),
                  },
                  {
                    path: 'parcels/:ref/edit',
                    lazy: () =>
                      import('@/features/parcel-create/parcel-edit-page').then((m) => ({
                        Component: m.ParcelEditRoute,
                      })),
                  },
                  {
                    // DS-04 §10 : boutiques du compte Pro ; verrouillée 🔒 PRO chez Lite (DS-03 §1.1)
                    path: 'shops',
                    lazy: () =>
                      import('@/features/shops/shops-page').then((m) => ({
                        Component: m.ShopsRoute,
                      })),
                  },
                  {
                    // DS-04 §3 : équipe du compte Pro (décision n° 106) ; verrouillée 🔒 PRO chez Lite
                    path: 'team',
                    lazy: () =>
                      import('@/features/team/team-page').then((m) => ({
                        Component: m.TeamRoute,
                      })),
                  },
                  {
                    path: 'team/new',
                    lazy: () =>
                      import('@/features/team/member-create-page').then((m) => ({
                        Component: m.MemberCreateRoute,
                      })),
                  },
                  {
                    path: 'team/:id',
                    lazy: () =>
                      import('@/features/team/member-page').then((m) => ({
                        Component: m.MemberRoute,
                      })),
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
