import { ScrollViewStyleReset } from 'expo-router/html';
import { paint, palettes } from '@/theme/colors';

// Rendered at export, without a browser
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        {/* No maximum-scale, which would stop people zooming in */}
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        {/* The app's scroll views scroll, not the page */}
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

// The gallery's wall until the app loads, and a ring on what the keyboard has reached
const css = `
body {
  background-color: ${palettes.gallery.light.wall};
}
:focus-visible {
  outline: 3px solid ${paint.focus};
  outline-offset: 3px;
}
input:focus-visible, textarea:focus-visible {
  outline: none;
}
@media (prefers-color-scheme: dark) {
  body {
    background-color: ${palettes.gallery.dark.wall};
  }
}`;
