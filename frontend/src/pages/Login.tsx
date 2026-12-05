import { LoginForm } from "@/components/LoginForm";
function Login() {
  return (
    <div className="flex w-full items-center justify-center px-6 md:px-10">
      <div className="w-full max-w-md">
        <LoginForm />
      </div>
    </div>
  );
}

export default Login;
