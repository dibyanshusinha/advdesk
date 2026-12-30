export const ErrorText = ({ error }) =>
  error ? (
    <p className="error" role="alert">
      {error.message}
    </p>
  ) : null;
