import { Link } from 'react-router-dom';
import { Empty, useTitle } from '../components/ui.jsx';

export default function NotFound() {
  useTitle('Not found');
  return (
    <div className="container-app page">
      <Empty title="This page is not showing">
        <Link to="/showtimes">See what is</Link>
      </Empty>
    </div>
  );
}
