import BasePageTemplate from '@/templates/BasePageTemplate';
import HomeLinksList from './HomeLinksList';

const Home: React.FC = () => {
  return (
    <BasePageTemplate>
      <HomeLinksList />
    </BasePageTemplate>
  );
};

export default Home;
