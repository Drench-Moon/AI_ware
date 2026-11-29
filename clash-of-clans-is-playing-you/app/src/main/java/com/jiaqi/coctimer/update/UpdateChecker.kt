package com.jiaqi.coctimer.update

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class AppUpdate(
    val version: String,
    val title: String,
    val notes: String,
    val pageUrl: String,
    val downloadUrl: String?
)

object UpdateChecker {
    private const val RELEASES_URL =
        "https://api.github.com/repos/Drench-Moon/AI_ware/releases?per_page=30"
    private const val RELEASE_PREFIX = "game-plays-you-v"

    fun check(currentVersion: String): AppUpdate? {
        val connection = URL(RELEASES_URL).openConnection() as HttpURLConnection
        connection.connectTimeout = 8_000
        connection.readTimeout = 10_000
        connection.requestMethod = "GET"
        connection.setRequestProperty("Accept", "application/vnd.github+json")
        connection.setRequestProperty("X-GitHub-Api-Version", "2022-11-28")
        connection.setRequestProperty("User-Agent", "Game-plays-you-Android")
        try {
            if (connection.responseCode != HttpURLConnection.HTTP_OK) {
                throw IllegalStateException("GitHub 返回 HTTP ${connection.responseCode}")
            }
            val body = connection.inputStream.bufferedReader().use { it.readText() }
            val releases = JSONArray(body)
            var latest: AppUpdate? = null
            for (index in 0 until releases.length()) {
                val release = releases.optJSONObject(index) ?: continue
                if (release.optBoolean("draft") || release.optBoolean("prerelease")) continue
                val tag = release.optString("tag_name")
                if (!tag.startsWith(RELEASE_PREFIX)) continue
                val version = tag.removePrefix(RELEASE_PREFIX)
                if (!isValidVersion(version)) continue
                val candidate = release.toUpdate(version) ?: continue
                if (latest == null || compareVersions(version, latest.version) > 0) latest = candidate
            }
            val result = latest ?: throw IllegalStateException("GitHub 尚未发布 Game plays you 正式版本")
            return result.takeIf { compareVersions(it.version, currentVersion) > 0 }
        } finally {
            connection.disconnect()
        }
    }

    fun compareVersions(first: String, second: String): Int {
        val left = versionParts(first)
        val right = versionParts(second)
        for (index in 0 until maxOf(left.size, right.size)) {
            val difference = left.getOrElse(index) { 0 }.compareTo(right.getOrElse(index) { 0 })
            if (difference != 0) return difference
        }
        return 0
    }

    private fun JSONObject.toUpdate(version: String): AppUpdate? {
        val pageUrl = optString("html_url").takeIf { it.startsWith("https://") } ?: return null
        val assets = optJSONArray("assets") ?: JSONArray()
        var downloadUrl: String? = null
        for (index in 0 until assets.length()) {
            val asset = assets.optJSONObject(index) ?: continue
            if (!asset.optString("name").endsWith(".apk", ignoreCase = true)) continue
            downloadUrl = asset.optString("browser_download_url").takeIf { it.startsWith("https://") }
            if (downloadUrl != null) break
        }
        return AppUpdate(
            version = version,
            title = optString("name").ifBlank { "Game plays you v$version" },
            notes = optString("body"),
            pageUrl = pageUrl,
            downloadUrl = downloadUrl
        )
    }

    private fun isValidVersion(version: String): Boolean = runCatching { versionParts(version) }.isSuccess

    private fun versionParts(version: String): List<Int> =
        version.removePrefix("v").substringBefore('-').split('.').map { part ->
            part.toIntOrNull()?.takeIf { it >= 0 }
                ?: throw IllegalArgumentException("无效版本号：$version")
        }
}
