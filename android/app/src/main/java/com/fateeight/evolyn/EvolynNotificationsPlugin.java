package com.fateeight.evolyn;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.JSArray;
import org.json.JSONException;

@CapacitorPlugin(name = "EvolynNotifications")
public class EvolynNotificationsPlugin extends Plugin {
  @PluginMethod
  public void openChannelSettings(PluginCall call) {
    String channelId = call.getString("channelId");
    Intent intent = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS);
    intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
    if (channelId != null && !channelId.isEmpty()) {
      intent.putExtra(Settings.EXTRA_CHANNEL_ID, channelId);
    }
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    getContext().startActivity(intent);
    call.resolve();
  }

  @PluginMethod
  public void openAppNotificationSettings(PluginCall call) {
    Intent intent = new Intent();
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
      intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
    } else {
      intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
      intent.setData(android.net.Uri.parse("package:" + getContext().getPackageName()));
    }
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    getContext().startActivity(intent);
    call.resolve();
  }

  /** Lembretes não devem marcar bolinha no launcher. */
  @PluginMethod
  public void disableChannelBadges(PluginCall call) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      call.resolve();
      return;
    }
    NotificationManager manager =
        (NotificationManager) getContext().getSystemService(android.content.Context.NOTIFICATION_SERVICE);
    if (manager == null) {
      call.resolve();
      return;
    }
    try {
      JSArray ids = call.getArray("channelIds");
      if (ids != null) {
        for (int i = 0; i < ids.length(); i += 1) {
          String channelId = ids.getString(i);
          NotificationChannel channel = manager.getNotificationChannel(channelId);
          if (channel != null) {
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
          }
        }
      }
    } catch (JSONException ignored) {
      // Best effort.
    }
    call.resolve();
  }
}
