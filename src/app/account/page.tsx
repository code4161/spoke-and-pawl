import { Orders } from '@/components/Forms.tsx';
import { PasskeyAccount } from '@/components/Shop.tsx';

export default function Account() {
  return <><h1>Your account</h1><p>An account is a passkey on your device. We keep no name, email or password.</p><PasskeyAccount /><Orders /></>;
}
