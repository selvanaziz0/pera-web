package com.pera.social

import android.Manifest
import android.content.Intent
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.WebResourceResponse
import android.widget.FrameLayout
import android.widget.LinearLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import androidx.webkit.WebResourceErrorCompat
import com.google.android.libraries.ads.mobile.sdk.MobileAds
import com.google.android.libraries.ads.mobile.sdk.banner.AdSize
import com.google.android.libraries.ads.mobile.sdk.banner.AdView
import com.google.android.libraries.ads.mobile.sdk.banner.BannerAd
import com.google.android.libraries.ads.mobile.sdk.banner.BannerAdRequest
import com.google.android.libraries.ads.mobile.sdk.common.AdLoadCallback
import com.google.android.libraries.ads.mobile.sdk.common.LoadAdError
import com.google.android.libraries.ads.mobile.sdk.initialization.InitializationConfig
import com.google.firebase.messaging.FirebaseMessaging

class MainActivity : ComponentActivity() {
    private var webView: WebView? = null
    private var pendingWebPermission: PermissionRequest? = null
    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null
    private var allowMultipleFiles = false
    private var adContainer: FrameLayout? = null
    private var bannerAdView: AdView? = null
    private var adsInitialized = false
    private var adLoadAttempted = false
    private var bannerLoaded = false
    private var bannerRequestedVisible = false
    @Volatile private var latestFcmToken: String? = null
    private lateinit var permissionLauncher: ActivityResultLauncher<Array<String>>
    private lateinit var fileChooserLauncher: ActivityResultLauncher<Intent>
    private lateinit var notificationPermissionLauncher: ActivityResultLauncher<String>

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        permissionLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
            val request = pendingWebPermission ?: return@registerForActivityResult
            pendingWebPermission = null
            if (results.values.all { it }) request.grant(request.resources) else request.deny()
        }
        fileChooserLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = pendingFileCallback ?: return@registerForActivityResult
            pendingFileCallback = null
            val multiple = allowMultipleFiles
            allowMultipleFiles = false
            val data = result.data
            if (result.resultCode != RESULT_OK || data == null) {
                callback.onReceiveValue(null)
                return@registerForActivityResult
            }
            val clip = data.clipData
            val selected = if (clip != null && clip.itemCount > 0) {
                (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).uri }
            } else {
                WebChromeClient.FileChooserParams.parseResult(result.resultCode, data)?.toList().orEmpty()
            }
            val files = selected.filter { it.scheme == "content" && !it.authority.isNullOrBlank() }.distinct()
            callback.onReceiveValue(when {
                files.isEmpty() -> null
                multiple -> files.toTypedArray()
                else -> arrayOf(files.first())
            })
        }
        notificationPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }
        createPeraNotificationChannel()

        window.statusBarColor = Color.rgb(244, 244, 244)
        window.navigationBarColor = Color.WHITE
        window.decorView.systemUiVisibility =
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR

        val appDomain = "pera-web-f5b2b.firebaseapp.com"
        val liveSiteHost = "selvanaziz0.github.io"
        val liveAppUrl = "https://$liveSiteHost/pera-web/app.html?refresh=${System.currentTimeMillis()}"
        val fallbackAppUrl = "https://$appDomain/assets/pera/app.html"
        var usingLocalFallback = false
        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain(appDomain)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        val browser = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = true
            settings.allowFileAccessFromFileURLs = false
            settings.allowUniversalAccessFromFileURLs = false
            settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.mediaPlaybackRequiresUserGesture = true
            settings.setSupportMultipleWindows(false)
            webViewClient = object : WebViewClientCompat() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                    assetLoader.shouldInterceptRequest(request.url)

                override fun shouldInterceptRequest(view: WebView, url: String): WebResourceResponse? =
                    assetLoader.shouldInterceptRequest(Uri.parse(url))

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val host = request.url.host
                    val path = request.url.path.orEmpty()
                    val liveAppPage = host == liveSiteHost && path.startsWith("/pera-web/")
                    val firebasePage = host == appDomain
                    return !(liveAppPage || firebasePage)
                }

                override fun onReceivedError(
                    view: WebView,
                    request: WebResourceRequest,
                    error: WebResourceErrorCompat
                ) {
                    super.onReceivedError(view, request, error)
                    if (request.isForMainFrame && request.url.host == liveSiteHost && !usingLocalFallback) {
                        usingLocalFallback = true
                        view.loadUrl(fallbackAppUrl)
                    }
                }

                override fun onPageFinished(view: WebView, url: String) {
                    super.onPageFinished(view, url)
                    val pageUri = Uri.parse(url)
                    val liveAppPage = pageUri.host == liveSiteHost && pageUri.path?.startsWith("/pera-web/") == true
                    val localFallbackPage = pageUri.host == appDomain && pageUri.path?.startsWith("/assets/") == true
                    if (!liveAppPage && !localFallbackPage) return
                    requestNotificationPermissionIfNeeded()
                    refreshFcmToken()
                    view.evaluateJavascript(
                        """
                        (function() {
                          if (window.__peraAdTimer) clearInterval(window.__peraAdTimer);
                          function updatePeraAd() {
                            var messages = document.querySelector('#page-messages');
                            var layout = document.querySelector('#messages-layout');
                            var inChat = document.body.classList.contains('chat-open') || !!(layout && layout.classList.contains('chat-open'));
                            var modalOpen = !!document.querySelector('.modal-backdrop.open');
                            var typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
                            var visible = !!(messages && messages.classList.contains('active') && !inChat && !modalOpen && !typing);
                            if (window.PeraAds) window.PeraAds.setBannerVisible(visible);
                          }
                          updatePeraAd();
                          window.__peraAdTimer = setInterval(updatePeraAd, 500);
                          document.addEventListener('focusin', updatePeraAd);
                          document.addEventListener('focusout', function() { setTimeout(updatePeraAd, 120); });
                        })();
                        """.trimIndent(), null
                    )
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    val androidPermissions = mutableListOf<String>()
                    val webResources = request.resources.toSet()
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE in webResources) androidPermissions += Manifest.permission.RECORD_AUDIO
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE in webResources) androidPermissions += Manifest.permission.CAMERA
                    if (androidPermissions.isEmpty() || webResources.any {
                            it !in setOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE, PermissionRequest.RESOURCE_VIDEO_CAPTURE)
                        }) {
                        request.deny()
                        return
                    }
                    val missing = androidPermissions.filter {
                        ContextCompat.checkSelfPermission(this@MainActivity, it) != PackageManager.PERMISSION_GRANTED
                    }
                    if (missing.isEmpty()) request.grant(request.resources)
                    else {
                        pendingWebPermission?.deny()
                        pendingWebPermission = request
                        permissionLauncher.launch(missing.toTypedArray())
                    }
                }

                override fun onPermissionRequestCanceled(request: PermissionRequest) {
                    if (pendingWebPermission == request) pendingWebPermission = null
                }

                override fun onShowFileChooser(
                    view: WebView,
                    filePathCallback: ValueCallback<Array<Uri>>,
                    fileChooserParams: FileChooserParams
                ): Boolean {
                    if (pendingFileCallback != null) {
                        filePathCallback.onReceiveValue(null)
                        return true
                    }
                    pendingFileCallback = filePathCallback
                    allowMultipleFiles = fileChooserParams.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                    return try {
                        val picker = fileChooserParams.createIntent()
                        picker.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultipleFiles)
                        fileChooserLauncher.launch(picker)
                        true
                    } catch (_: Exception) {
                        pendingFileCallback = null
                        allowMultipleFiles = false
                        filePathCallback.onReceiveValue(null)
                        true
                    }
                }
            }
            addJavascriptInterface(PeraAdsBridge(), "PeraAds")
            addJavascriptInterface(PeraNotificationsBridge(), "PeraNativeNotifications")
        }
        webView = browser
        adContainer = FrameLayout(this).apply {
            visibility = View.GONE
            setBackgroundColor(Color.TRANSPARENT)
        }
        val appLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(browser, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
            addView(adContainer, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        }
        setContentView(appLayout)
        initializeAds()

        browser.clearCache(true)
        browser.loadUrl(liveAppUrl)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val page = webView ?: return finish()
                val backScript = """
                    (function() {
                      var modal = document.querySelector('.modal-backdrop.open');
                      if (modal) {
                        var close = modal.querySelector('[data-close]');
                        if (close) close.click();
                        else modal.classList.remove('open');
                        return true;
                      }
                      var layout = document.querySelector('#messages-layout');
                      if (layout && layout.classList.contains('chat-open')) {
                        document.querySelector('#back-to-conversations')?.click();
                        return true;
                      }
                      if (document.querySelector('.screen.active:not(#page-messages)')) {
                        window.go?.('messages');
                        return true;
                      }
                      return false;
                    })()
                """.trimIndent()
                page.evaluateJavascript(backScript) { handled ->
                    if (handled != "true") finish()
                }
            }
        })
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView?.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        pendingWebPermission?.deny()
        pendingWebPermission = null
        pendingFileCallback?.onReceiveValue(null)
        pendingFileCallback = null
        allowMultipleFiles = false
        bannerAdView?.let { ad ->
            (ad.parent as? ViewGroup)?.removeView(ad)
            ad.destroy()
        }
        bannerAdView = null
        adContainer = null
        webView?.apply { stopLoading(); destroy() }
        webView = null
        super.onDestroy()
    }

    private inner class PeraAdsBridge {
        @JavascriptInterface
        fun setBannerVisible(visible: Boolean) {
            runOnUiThread { updateBannerVisibility(visible) }
        }
    }

    private inner class PeraNotificationsBridge {
        @JavascriptInterface
        fun getToken(): String = latestFcmToken
            ?: getSharedPreferences("pera_notifications", MODE_PRIVATE).getString("fcm_token", "").orEmpty()
    }

    private fun refreshFcmToken() {
        FirebaseMessaging.getInstance().token
            .addOnSuccessListener { token ->
                latestFcmToken = token
                getSharedPreferences("pera_notifications", MODE_PRIVATE).edit().putString("fcm_token", token).apply()
                val tokenJson = org.json.JSONObject.quote(token)
                webView?.post {
                    webView?.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('pera:fcm-token',{detail:$tokenJson}));",
                        null
                    )
                }
            }
            .addOnFailureListener { error -> Log.w("PeraNotifications", "FCM token alınamadı", error) }
    }

    private fun createPeraNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel(
            PeraMessagingService.CHANNEL_ID,
            "Sohbet mesajları",
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = "Pera'daki yeni sohbet mesajları"
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
        val preferences = getSharedPreferences("pera_notifications", MODE_PRIVATE)
        if (preferences.getBoolean("permission_requested", false)) return
        preferences.edit().putBoolean("permission_requested", true).apply()
        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    private fun initializeAds() {
        if (BuildConfig.ADMOB_APP_ID.isBlank() || BuildConfig.ADMOB_BANNER_UNIT_ID.isBlank()) return
        Thread {
            try {
                MobileAds.initialize(
                    this,
                    InitializationConfig.Builder(BuildConfig.ADMOB_APP_ID).build()
                ) {
                    runOnUiThread {
                        adsInitialized = true
                        if (bannerRequestedVisible) loadBannerAd()
                    }
                }
            } catch (error: Exception) {
                Log.w("PeraAds", "Ad SDK could not initialize", error)
            }
        }.start()
    }

    private fun updateBannerVisibility(visible: Boolean) {
        bannerRequestedVisible = visible
        if (!visible) {
            adContainer?.visibility = View.GONE
            return
        }
        if (!adsInitialized) return
        if (!adLoadAttempted) loadBannerAd()
        adContainer?.visibility = if (bannerLoaded) View.VISIBLE else View.GONE
    }

    private fun loadBannerAd() {
        val container = adContainer ?: return
        if (adLoadAttempted) return
        adLoadAttempted = true
        val widthDp = (resources.displayMetrics.widthPixels / resources.displayMetrics.density).toInt()
        val adSize = AdSize.getLargeAnchoredAdaptiveBannerAdSize(this, widthDp)
        val adView = AdView(this)
        bannerAdView = adView
        container.addView(adView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
        val request = BannerAdRequest.Builder(BuildConfig.ADMOB_BANNER_UNIT_ID, adSize).build()
        adView.loadAd(request, object : AdLoadCallback<BannerAd> {
            override fun onAdLoaded(ad: BannerAd) {
                runOnUiThread {
                    bannerLoaded = true
                    container.visibility = if (bannerRequestedVisible) View.VISIBLE else View.GONE
                }
            }

            override fun onAdFailedToLoad(adError: LoadAdError) {
                Log.d("PeraAds", "Banner not available: $adError")
                runOnUiThread { container.visibility = View.GONE }
            }
        })
    }
}
