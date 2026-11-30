// Shows the server's main error message and, for a 400 validation failure,
// one line per failing field from the `details` array.
function ErrorDetails({ error }) {
  if (!error) {
    return null;
  }

  return (
    <div className="form-error" role="alert">
      <p>{error.message}</p>
      {error.details?.length > 0 && (
        <ul>
          {error.details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default ErrorDetails;
