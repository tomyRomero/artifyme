import Head from 'expo-router/head';

// Of the browser tab
export function PageTitle({ title }: { title: string }) {
  return (
    <Head>
      <title>{title === 'ArtifyMe' ? title : `${title} - ArtifyMe`}</title>
    </Head>
  );
}
