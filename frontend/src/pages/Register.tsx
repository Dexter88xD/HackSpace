import { Link } from "react-router-dom";
import { FieldDescription } from "../components/ui/field";
import { RegistrationForm } from "../components/RegistrationForm";

function Register() {
  return (
    <div className="flex w-full items-center justify-center px-6 md:px-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <RegistrationForm />
        <FieldDescription className="px-6 text-center">
          By creating an account, you agree to our{" "}
          <Link to="/terms">Terms of Service</Link> and{" "}
          <Link to="/privacy">Privacy Policy</Link>.
        </FieldDescription>
      </div>
    </div>
  );
}

export default Register;
