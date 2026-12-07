import Foundation

enum PlaybackBenchmark {
    static func measure(_ label: String, seconds: Int) async throws {
        let before = try snapshot()
        try await Task.sleep(for: .seconds(seconds))
        let after = try snapshot()
        let elapsed = after.uptime - before.uptime
        let cpu = (after.cpu - before.cpu) / elapsed * 100
        let totalCPU = cpu / Double(ProcessInfo.processInfo.activeProcessorCount)
        print(String(
            format: "%@: %.1f s, CPU %.2f%% de um núcleo (%.2f%% da capacidade lógica), pico RSS %.1f MiB",
            label, elapsed, cpu, totalCPU, after.peakRSS
        ))
    }

    private static func snapshot() throws -> (uptime: Double, cpu: Double, peakRSS: Double) {
        var usage = rusage()
        guard getrusage(RUSAGE_SELF, &usage) == 0 else {
            throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO)
        }
        let user = Double(usage.ru_utime.tv_sec) + Double(usage.ru_utime.tv_usec) / 1_000_000
        let system = Double(usage.ru_stime.tv_sec) + Double(usage.ru_stime.tv_usec) / 1_000_000
        return (
            ProcessInfo.processInfo.systemUptime,
            user + system,
            Double(usage.ru_maxrss) / 1_048_576
        )
    }
}
