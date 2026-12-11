declare const gateway: {
  fetch(request: Request, env: Record<string, unknown>): Promise<Response>;
};

export default gateway;
