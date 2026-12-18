import { useNavigate } from "react-router-dom";
import { Button } from "./ui/button";

export function NotFound() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
      <h1 className="text-4xl font-bold text-gray-900">404</h1>
      <p className="text-gray-600">The page you are looking for does not exist.</p>
      <Button onClick={() => navigate("/")}>Back to Dashboard</Button>
    </div>
  );
}

export default NotFound;
