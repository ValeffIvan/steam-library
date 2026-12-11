/** Errors that cross layers: adapters throw them, the UI and CLI handle them. */
export class ProfileNotFoundError extends Error {
  constructor(readonly ref: string) {
    super(`No encontré el perfil «${ref.slice(0, 60)}».`);
    this.name = 'ProfileNotFoundError';
  }
}

export class PrivateLibraryError extends Error {
  constructor(readonly profileName: string) {
    super(`La biblioteca de ${profileName.slice(0, 60)} es privada.`);
    this.name = 'PrivateLibraryError';
  }
}

export class TooManyProfilesError extends Error {
  constructor(readonly max: number) {
    super(`Podés combinar hasta ${max} perfiles.`);
    this.name = 'TooManyProfilesError';
  }
}
