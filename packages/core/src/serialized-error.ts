export interface SerializedError {
  cause?: SerializedError;
  message: string;
  name: string;
  stack?: string;
}

export const serializeError = (
  error: unknown,
  seen = new WeakSet<object>(),
): SerializedError => {
  if (!(error instanceof Error)) {
    return { name: "Error", message: String(error) };
  }
  if (seen.has(error)) {
    return { name: error.name, message: error.message };
  }
  seen.add(error);
  const serialized: SerializedError = {
    name: error.name,
    message: error.message,
    stack: error.stack,
  };
  if (error.cause !== undefined) {
    serialized.cause = serializeError(error.cause, seen);
  }
  return serialized;
};

export const deserializeError = (serialized: SerializedError): Error => {
  const options =
    serialized.cause === undefined
      ? undefined
      : { cause: deserializeError(serialized.cause) };
  const error = new Error(serialized.message, options);
  error.name = serialized.name;
  if (serialized.stack !== undefined) {
    error.stack = serialized.stack;
  }
  return error;
};
