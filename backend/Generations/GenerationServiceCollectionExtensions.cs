namespace ArtifyMe.Generations;

public static class GenerationServiceCollectionExtensions
{
    public static IServiceCollection AddGenerations(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<GenerationSettings>()
            .Bind(configuration.GetSection("Generation"))
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddScoped<IGenerationRepository, GenerationRepository>();
        services.AddScoped<IGenerationService, GenerationService>();
        services.AddScoped<GenerationProcessor>();
        services.AddSingleton<GenerationWorker>();
        if (configuration.GetValue("Generation:WorkerEnabled", true))
            services.AddHostedService(provider => provider.GetRequiredService<GenerationWorker>());
        return services;
    }
}
