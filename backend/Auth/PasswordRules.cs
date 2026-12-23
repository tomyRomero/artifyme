namespace ArtifyMe.Auth;

// Not checked at sign-in: accounts made under older rules must still get in
public static class PasswordRules
{
    public const int MinLength = 12;
    public const int MaxLength = 128;
    public const string LengthMessage = "Password must be between 12 and 128 characters.";
}
