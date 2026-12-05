import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SessionProvider, useSession } from './auth/SessionProvider';
import { AppShell } from './components/AppShell';
import { ErrorState, Loading } from './components/States';
import { SignIn } from './screens/SignIn';
import { NewRequest } from './screens/NewRequest';
import { Today } from './screens/Today';
import { WorkOrder } from './screens/WorkOrder';
import { Registry } from './screens/Registry';
import { RoomDetail } from './screens/RoomDetail';
import { AssetDetail } from './screens/AssetDetail';
import './styles.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } },
});

/** Shows sign-in until there is a session and a property membership. */
function AuthGate() {
  const { session, membership, membershipError, signOut } = useSession();
  if (session === undefined) return <Loading />;
  if (!session) return <SignIn />;
  if (membershipError) return <ErrorState error={membershipError} onRetry={signOut} />;
  if (membership === undefined) return <Loading />;
  if (membership === null) {
    return <ErrorState error={new Error('This account has no property access.')} onRetry={signOut} />;
  }
  return <Outlet />;
}

/** Front desk starts on the request form; maintenance starts on today's queue. */
function Home() {
  const { membership } = useSession();
  return <Navigate to={membership?.role === 'front_desk' ? '/requests/new' : '/today'} replace />;
}

const router = createBrowserRouter([
  {
    element: <AuthGate />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <Home /> },
          { path: 'requests/new', element: <NewRequest /> },
          { path: 'today', element: <Today /> },
          { path: 'work-orders/:id', element: <WorkOrder /> },
          { path: 'registry', element: <Registry /> },
          { path: 'registry/rooms/:number', element: <RoomDetail /> },
          { path: 'registry/assets/:id', element: <AssetDetail /> },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
    </QueryClientProvider>
  </StrictMode>,
);
