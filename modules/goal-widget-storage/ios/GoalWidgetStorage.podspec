Pod::Spec.new do |s|
  s.name           = 'GoalWidgetStorage'
  s.version        = '1.0.0'
  s.summary        = 'App Group storage for Goal Notebook widgets'
  s.description    = 'Shares today snapshot with WidgetKit'
  s.author         = 'Goal Notebook'
  s.homepage       = 'https://github.com/Almos-Pal/goal-notebook'
  s.platforms      = { :ios => '17.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'WidgetKit'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
  s.source_files = '**/*.{h,m,mm,swift}'
end
