import { Entity, EntityProps, Id, PersonName, Result, Url } from '@literaclubs/shared';

export interface ProfileProps extends EntityProps {
  name: string;
  avatarUrl?: string;
}

export class Profile extends Entity<Profile, ProfileProps> {
  private constructor(props: ProfileProps) {
    super(props);
  }

  static create(props: ProfileProps): Profile {
    const result = Profile.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: ProfileProps): Result<Profile> {
    const id = Id.tryCreate(props.id!);
    const name = PersonName.tryCreate(props.name);
    const avatarUrl = props.avatarUrl === undefined ? undefined : Url.tryCreate(props.avatarUrl);

    const combined = Result.combine([id, name, ...(avatarUrl ? [avatarUrl] : [])]);
    if (combined.isFailure) return Result.fail(combined.errors!);

    return Result.ok(
      new Profile({
        ...props,
        id: id.instance.value,
        name: name.instance.value,
        avatarUrl: avatarUrl?.instance.value,
      }),
    );
  }

  get name(): string {
    return this.props.name;
  }

  get avatarUrl(): string | undefined {
    return this.props.avatarUrl;
  }
}
