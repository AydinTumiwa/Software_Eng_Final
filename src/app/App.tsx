import { RouterProvider } from 'react-router';
import { router } from './routes';
import { Toaster } from './components/ui/sonner';
import { ThemeProvider } from 'next-themes';
import { AuthProvider } from './auth/AuthContext';

export default function App() {
  // DESIGN: the site opens in light mode (defaultTheme="light"), and
  // enableSystem={false} ignores the computer's own dark mode setting. The
  // moon/sun button switches modes and the browser remembers the choice for
  // the next visit.
  // <Toaster /> shows the short pop-up messages such as "Signed out".
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
      <Toaster />
    </ThemeProvider>
  );
}
