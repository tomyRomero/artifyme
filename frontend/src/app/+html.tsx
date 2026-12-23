import { ScrollViewStyleReset } from 'expo-router/html';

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
        {/* The canvas color, until the app loads */}
        <style dangerouslySetInnerHTML={{ __html: background }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

const background = `
body {
  background-color: #F5F3FF;
}
@media (prefers-color-scheme: dark) {
  body {
    background-color: #0D0B1E;
  }
}`;
