import { Navigate } from 'react-router-dom';

export function RemindersPage() {
  return <Navigate to="/atividades?tab=notificacoes" replace />;
}
