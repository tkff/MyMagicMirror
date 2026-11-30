#!/bin/bash
# Script to restore MagicMirror modules and config
# Usage: ./restore_modules.sh <module_name>
# Module names: all, config, calendar, clock, compliments, newsfeed, weather, wallpaper, internet-monitor
# - Use 'all' or 'default' to restore all default modules and config.js
# - Use 'config' to restore only the config.js file
# - Individual module restoration also restores config.js automatically

BACKUP_DIR="$HOME/mm_backup/modules"
CONFIG_BACKUP="$HOME/mm_backup/config.js.backup"
MM_DIR="/home/ucmedia/MyMagicMirror"
CONFIG_DIR="$MM_DIR/config"

case "$1" in
  all|default)
    echo "Restoring all default modules..."
    cp -r "$BACKUP_DIR/default/alert" "$MM_DIR/modules/default/" 2>/dev/null
    cp -r "$BACKUP_DIR/default/calendar" "$MM_DIR/modules/default/" 2>/dev/null
    cp -r "$BACKUP_DIR/default/clock" "$MM_DIR/modules/default/" 2>/dev/null
    cp -r "$BACKUP_DIR/default/compliments" "$MM_DIR/modules/default/" 2>/dev/null
    cp -r "$BACKUP_DIR/default/helloworld" "$MM_DIR/modules/default/" 2>/dev/null
    cp -r "$BACKUP_DIR/default/newsfeed" "$MM_DIR/modules/default/" 2>/dev/null
    cp -r "$BACKUP_DIR/default/updatenotification" "$MM_DIR/modules/default/" 2>/dev/null
    cp -r "$BACKUP_DIR/default/weather" "$MM_DIR/modules/default/" 2>/dev/null
    cp "$BACKUP_DIR/default/defaultmodules.js" "$MM_DIR/modules/default/" 2>/dev/null
    cp "$BACKUP_DIR/default/utils.js" "$MM_DIR/modules/default/" 2>/dev/null
    echo "Restoring custom modules (Wallpaper, internet-monitor)..."
    if [ -d "$BACKUP_DIR/Wallpaper" ]; then
      cp -r "$BACKUP_DIR/Wallpaper" "$MM_DIR/modules/" 2>/dev/null && echo "Wallpaper module restored!" || echo "Warning: Could not restore Wallpaper module"
    fi
    if [ -d "$BACKUP_DIR/internet-monitor" ]; then
      cp -r "$BACKUP_DIR/internet-monitor" "$MM_DIR/modules/" 2>/dev/null && echo "internet-monitor module restored!" || echo "Warning: Could not restore internet-monitor module"
    fi
    echo "Restoring config.js..."
    if [ -f "$CONFIG_BACKUP" ]; then
      cp "$CONFIG_BACKUP" "$CONFIG_DIR/config.js" 2>/dev/null && echo "Config restored successfully!" || echo "Warning: Could not restore config.js"
    else
      echo "Warning: Config backup not found at $CONFIG_BACKUP"
    fi
    echo "All default modules, custom modules, and config restored successfully!"
    ;;
  config)
    echo "Restoring config.js..."
    if [ -f "$CONFIG_BACKUP" ]; then
      cp "$CONFIG_BACKUP" "$CONFIG_DIR/config.js" 2>/dev/null && echo "Config restored successfully!" || echo "Error: Could not restore config.js"
    else
      echo "Error: Config backup not found at $CONFIG_BACKUP"
      exit 1
    fi
    ;;
  calendar)
    echo "Restoring calendar module..."
    cp -r "$BACKUP_DIR/default/calendar" "$MM_DIR/modules/default/"
    if [ -f "$CONFIG_BACKUP" ]; then
      echo "Restoring config.js..."
      cp "$CONFIG_BACKUP" "$CONFIG_DIR/config.js" 2>/dev/null && echo "Config restored successfully!" || echo "Warning: Could not restore config.js"
    fi
    ;;
  clock)
    echo "Restoring clock module..."
    cp -r "$BACKUP_DIR/default/clock" "$MM_DIR/modules/default/"
    if [ -f "$CONFIG_BACKUP" ]; then
      echo "Restoring config.js..."
      cp "$CONFIG_BACKUP" "$CONFIG_DIR/config.js" 2>/dev/null && echo "Config restored successfully!" || echo "Warning: Could not restore config.js"
    fi
    ;;
  compliments)
    echo "Restoring compliments module..."
    cp -r "$BACKUP_DIR/default/compliments" "$MM_DIR/modules/default/"
    if [ -f "$CONFIG_BACKUP" ]; then
      echo "Restoring config.js..."
      cp "$CONFIG_BACKUP" "$CONFIG_DIR/config.js" 2>/dev/null && echo "Config restored successfully!" || echo "Warning: Could not restore config.js"
    fi
    ;;
  newsfeed)
    echo "Restoring newsfeed module..."
    cp -r "$BACKUP_DIR/default/newsfeed" "$MM_DIR/modules/default/"
    if [ -f "$CONFIG_BACKUP" ]; then
      echo "Restoring config.js..."
      cp "$CONFIG_BACKUP" "$CONFIG_DIR/config.js" 2>/dev/null && echo "Config restored successfully!" || echo "Warning: Could not restore config.js"
    fi
    ;;
  weather)
    echo "Restoring weather module..."
    cp -r "$BACKUP_DIR/default/weather" "$MM_DIR/modules/default/"
    if [ -f "$CONFIG_BACKUP" ]; then
      echo "Restoring config.js..."
      cp "$CONFIG_BACKUP" "$CONFIG_DIR/config.js" 2>/dev/null && echo "Config restored successfully!" || echo "Warning: Could not restore config.js"
    fi
    ;;
  wallpaper)
    echo "Restoring Wallpaper module..."
    cp -r "$BACKUP_DIR/Wallpaper" "$MM_DIR/modules/"
    ;;
  internet-monitor)
    echo "Restoring internet-monitor module..."
    cp -r "$BACKUP_DIR/internet-monitor" "$MM_DIR/modules/"
    ;;
  *)
    echo "Unknown module: $1"
    echo "Available modules: all, config, calendar, clock, compliments, newsfeed, weather, wallpaper, internet-monitor"
    echo "Use 'all' or 'default' to restore all default modules and config"
    echo "Use 'config' to restore only the config.js file"
    exit 1
    ;;
esac

if [ "$1" != "all" ] && [ "$1" != "default" ] && [ "$1" != "config" ]; then
  echo "Module $1 restored. Please test MagicMirror now."
fi

