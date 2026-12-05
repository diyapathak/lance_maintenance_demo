import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SessionProvider, useSession } from './auth/SessionProvider';
import { AppShell } from './components/AppShell';
import { ErrorState, Loading } from './components/States';
import { SignIn } from './screens/SignIn';
import { NewRequest } from './screens/NewRequest';
import { WorkOrder } from './screens/WorkOrder';
import { Registry } from './screens/Registry';
import { RoomDetail } from './screens/RoomDetail';
import { AssetDetail } from './screens/AssetDetail';
import { Readings } from './screens/Readings';
import { Home } from './screens/Home';
import { Todos } from './screens/Todos';
import { PM } from './screens/PM';
import { Learn } from './screens/Learn';
import { LearnModel } from './screens/LearnModel';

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

/** Each role's home: front desk tracks guest requests; maintenance works today's list. */
export const homePath = (role: string | undefined) => (role === 'front_desk' ? '/todos' : '/home');

function RoleHome() {
  const { membership } = useSession();
  return <Navigate to={homePath(membership?.role)} replace />;
}

/** Home, PM, and Readings are maintenance pages; front desk goes to To-Dos. */
function MaintenanceOnly({ children }: { children: React.ReactNode }) {
  const { membership } = useSession();
  return membership?.role === 'maintenance' ? <>{children}</> : <Navigate to="/todos" replace />;
}

const router = createBrowserRouter([
  {
    element: <AuthGate />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <RoleHome /> },
          { path: 'home', element: <MaintenanceOnly><Home /></MaintenanceOnly> },
          { path: 'learn', element: <MaintenanceOnly><Learn /></MaintenanceOnly> },
          { path: 'learn/:modelId', element: <LearnModel /> },
          { path: 'todos', element: <Todos /> },
          { path: 'requests/new', element: <NewRequest /> },
          { path: 'work-orders/:id', element: <WorkOrder /> },
          { path: 'registry', element: <Registry /> },
          { path: 'registry/rooms/:number', element: <RoomDetail /> },
          { path: 'registry/assets/:id', element: <AssetDetail /> },
          { path: 'pm', element: <MaintenanceOnly><PM /></MaintenanceOnly> },
          { path: 'readings', element: <MaintenanceOnly><Readings /></MaintenanceOnly> },
          // Old paths from earlier versions of the demo
          { path: 'today', element: <Navigate to="/" replace /> },
          { path: 'requests', element: <Navigate to="/" replace /> },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
    </QueryClientProvider>
  );
}
