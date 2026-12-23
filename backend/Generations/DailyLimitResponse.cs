using Microsoft.AspNetCore.Mvc;

namespace ArtifyMe.Generations;

public static class DailyLimitResponse
{
    // The app tells a daily limit from one that is over in a minute by the code
    public static ObjectResult DailyLimitReached(this ControllerBase controller, DailyLimitReachedException e)
    {
        controller.Response.Headers.RetryAfter = ((int)Math.Ceiling(e.RetryAfter.TotalSeconds)).ToString();
        return controller.Problem(statusCode: StatusCodes.Status429TooManyRequests, title: e.Message,
            extensions: new Dictionary<string, object?> { ["code"] = "daily_limit" });
    }
}
