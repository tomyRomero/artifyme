using System.Net.Sockets;

namespace ArtifyMe.Auth;

public static class RateLimitPolicies
{
    public const string Auth = "auth";

    // Whom a request counts for. One IPv6 connection has a whole network of addresses, all with the
    // same first half.
    public static string CallerOf(HttpContext context)
    {
        var address = context.Connection.RemoteIpAddress;
        if (address is { IsIPv4MappedToIPv6: true })
            address = address.MapToIPv4();
        return address is { AddressFamily: AddressFamily.InterNetworkV6 }
            ? Convert.ToHexString(address.GetAddressBytes(), 0, 8)
            : address?.ToString() ?? "unknown";
    }
}
