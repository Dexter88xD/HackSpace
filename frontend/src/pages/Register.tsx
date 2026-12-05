import { RegistrationForm } from "../components/RegistrationForm";

function Register() {
  return (
    <div className="flex w-full items-center justify-center px-6 md:px-10">
      <div className="w-full max-w-md">
        <RegistrationForm />
      </div>
    </div>
  );
}

export default Register;
